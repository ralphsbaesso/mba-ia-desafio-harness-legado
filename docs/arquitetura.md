# Arquitetura

Como o código do Balcão está organizado hoje, para quem vai mexer nele. Cada afirmação aqui foi
conferida no código; as regras que as vigiam estão em [gates.md](gates.md) (o ID entre parênteses).
Como subir e testar: [ambiente.md](ambiente.md).

## Processos

Três processos por cópia, todos lançados por `./scripts/up.sh`:

| Processo | Entrada | O que faz |
|---|---|---|
| API | `api/src/main.ts` | Express; lê a config, monta os serviços pela composição e escuta na porta da cópia |
| Worker de triagem | `api/src/jobs/triage-worker.ts` | Laço que classifica os chamados pendentes; só fala com o banco |
| Front | `web/src/main.tsx` (servido pelo Vite) | React; fala com a API só por HTTP |

## Camadas da API (`api/src/`)

| Pasta ou arquivo | Papel | Pode importar |
|---|---|---|
| `api/src/domain/` | Tipos do domínio (`Ticket`, `CurrentUser`, papéis, status, categorias, prioridades), `formatTicketRef` e `DomainError` com a união `DomainErrorCode` | nada do projeto |
| `api/src/config/` | `loadConfig()`: único lugar que lê `process.env` (e um `api/.env` opcional, se existir); valida com zod e devolve o tipo `Config` | bibliotecas |
| `api/src/repositories/` | Acesso ao banco: uma interface (`TicketRepository`) e a implementação Prisma (`PrismaTicketRepository`) por recurso; `api/src/repositories/prisma.ts` tem `createPrismaClient` | `@prisma/client`, `domain/` |
| `api/src/integrations/` | `api/src/integrations/ai-client.ts`: classificação e sugestão de resposta, modo fake (palavras-chave) e modo OpenAI | `openai`, `domain/` |
| `api/src/services/` | Regras de negócio; lançam `DomainError`; recebem repositórios e funções por construtor | `domain/`, tipos e interfaces de `repositories/`, outros serviços |
| `api/src/http/` | `api/src/http/app.ts` (`createApp`), `api/src/http/routes/` (`createXRoutes`), `api/src/http/middlewares/auth.ts` (`createAuth`, `requireRole`), `api/src/http/errors.ts` (mapa de status e tratador), `api/src/http/express.d.ts` (`req.user`) | express, multer, `services/`, `domain/` |
| `api/src/composition.ts` | Monta cliente Prisma, repositórios, integrações e serviços (`createApiServices`, `createTriageService`) | `config/`, `repositories/`, `integrations/`, `services/` |
| `api/src/main.ts` | Entrada da API: `loadConfig` → `createApiServices` → `createApp` → `listen` | `config/`, composição, `http/` |
| `api/src/jobs/triage-worker.ts` | Entrada do worker: `loadConfig` → `createTriageService` → laço | `config/`, composição |

Sentido das dependências (seta = "importa"):

```mermaid
flowchart LR
  main[main.ts] --> http
  main --> composition
  jobs[jobs/triage-worker.ts] --> composition
  main --> config
  jobs --> config
  composition --> config
  composition --> integrations
  composition --> repositories
  composition --> services
  http --> services
  services --> repositories
  services --> domain
  repositories --> domain
  integrations --> domain
  http --> domain
```

O que cada camada não pode importar, e o gate que barra, está em [gates.md](gates.md) (G4 a G9, R1, R2, R5, R6).

O que **não** tem regra: nada impede um repositório de importar um serviço, nem um serviço de
importar a classe concreta `Prisma<Nome>Repository` em vez da interface; nenhum faz isso hoje, e um
ciclo (G9) apareceria logo. Mantenha o sentido do diagrama. Em `api/src/`, `PrismaClient` só é
instanciado em `api/src/repositories/prisma.ts`; a seed (`api/prisma/seed.ts`, fora de `api/src/`) cria
o dela, fora da R2 de propósito.

## Como a config chega a cada módulo

1. `api/src/config/env.ts` lê o ambiente uma vez (`loadConfig()` sem argumento guarda o resultado) e
   falha na subida com a lista do que está inválido. O `api/.env`, se existir, só preenche variável
   ausente; a subida exporta todas as da cópia, então ele não vale nela.
2. Quem chama `loadConfig()`: `main.ts`, `jobs/triage-worker.ts`, `api/prisma/seed.ts` e
   `api/test/integration/helpers.ts`. Mais ninguém.
3. Daí em diante a config desce por parâmetro: a composição passa `databaseUrl` ao
   `createPrismaClient`, `uploadDir` ao `AttachmentService` e o modo e a chave de IA (montados num ponto
   só, `aiSettings`) às funções de `integrations/`; `main.ts` passa `webOrigins` e `jwtSecret` ao
   `createApp`, que cria o `createAuth(jwtSecret, userExists)`. Serviço, repositório e rota nunca leem config.
4. No front, `web/src/config/index.ts` exporta `API_URL` (de `VITE_API_URL`, sem barra final); as
   chamadas importam de lá.

A lista das variáveis, padrões e quem as define está em [ambiente.md](ambiente.md#variáveis-de-ambiente).

## Onde entra cada tipo de código novo

Depois de cada passo, `./scripts/gates.sh`. Arquivo novo que ninguém importa sai como `G10`.

**Uma rota nova** (ex.: um recurso hipotético `tags`):

1. Regra de negócio num serviço (abaixo); a rota só traduz HTTP.
2. Recurso novo: `api/src/http/routes/<recurso>.ts` exportando `createXRoutes(deps)`. Sub-rota de um
   recurso existente vai no arquivo daquele recurso (ex.: `/api/tickets/:id/<algo>` em
   `api/src/http/routes/tickets.ts`), sem arquivo nem registro novos. A fábrica recebe por `deps` os serviços
   e, se precisar de login, `auth: Auth`; usa `deps.auth.requireAuth`, `requireRole('agent', 'admin')`
   e `asyncHandler` (de `api/src/http/errors.ts`), que entrega o erro lançado ao tratador.
3. Registre em `api/src/http/app.ts`: `app.use('/api/<recurso>', createXRoutes({ ...deps, auth }))`,
   antes do `notFoundHandler`. Se a rota precisa de um serviço novo, acrescente-o ao tipo `AppDeps`.
4. Resposta de sucesso: monte o JSON na rota (datas com `toISOString()`, como `toTicketJson`). Erro:
   lance `DomainError` (no serviço, ou na rota quando o erro é da borda, como o 503 da saúde); a
   rota nunca responde erro à mão: `res.status(...)` só com literal menor que 400, e nada de
   `sendStatus`/`writeHead` de erro nem `statusCode =` (o formato sairia diferente). A
   [R6](gates.md#r6) barra.
5. Acrescentar é permitido; o que já existe (rotas, corpos, status, códigos de erro) não muda e a
   caixa-preta continua passando sem ser alterada. Anote a rota nova em
   [pontos-em-aberto.md](pontos-em-aberto.md), porque a caixa-preta não a cobre.

**Um serviço novo:**

1. `api/src/services/<nome>-service.ts`, uma classe que recebe por construtor o que usa: interfaces de
   repositório (ou um `Pick<...>` delas) e funções (ex.: o classificador de IA). Nada de `new` de
   repositório nem de cliente Prisma dentro do serviço.
2. Erros de regra: `throw new DomainError('<código>', '<mensagem em português>')`.
3. Teste unitário ao lado, `api/src/services/<nome>-service.test.ts`, com repositórios falsos (veja
   `api/src/services/ticket-service.test.ts`). Os testes `api/src/**/*.test.ts` rodam no gate G3 e não
   usam banco. O falso tem o tipo de verdade: implementa a interface inteira (método que o caso não
   alcança pode rejeitar), ou é o serviço real sobre um repositório falso, ou uma subclasse; nunca
   `as unknown as` nem `as never`, que a [R8](gates.md#r8) barra.
4. Instancie na composição (`createApiServices` em `api/src/composition.ts`) e devolva-o ali; quem usa
   recebe por `deps`.

**Um repositório novo:**

1. `api/src/repositories/<nome>-repository.ts` com a interface (o que o serviço vê) e a classe
   `Prisma<Nome>Repository` que recebe `PrismaClient` por construtor.
2. Instancie na composição com o `prisma` que ela já cria. Nunca crie outro cliente.
3. Teste de integração, se valer: `api/test/integration/` (precisa de banco; ver
   [ambiente.md](ambiente.md#testes-de-integração)).

**Uma mudança de schema:** edite `api/prisma/schema.prisma` e gere a migration com o ambiente da cópia:
`cd api && node ../scripts/lib/ambiente.mjs executar -- ./node_modules/.bin/prisma migrate dev --name <nome>`.
Nunca edite uma migration já aplicada (`api/prisma/migrations/`). A subida aplica as pendentes com
`prisma migrate deploy` e roda `prisma generate`.

**Uma integração nova** (outro provedor externo):

1. Em `api/src/integrations/`. SDK de terceiros fica aqui; `openai` não sai daqui (G7).
2. Exponha funções que recebem as configurações por parâmetro (como `classifyTicket(ticket, ai)`).
3. Na composição, embrulhe numa função e injete no serviço (`(input) => suggestReply(input, ai)`).
   O serviço declara só o tipo da função de que precisa; nunca importa `integrations/` (R5).

**Uma variável de ambiente nova:**

1. Em `api/src/config/env.ts`: acrescente ao `schema` (com padrão, se fizer sentido), ao tipo `Config`
   e ao objeto que `parseConfig` devolve (sem esse campo, o valor é lido e descartado); teste em
   `api/src/config/env.test.ts`.
2. Se o valor muda por cópia (porta, caminho), a subida tem de defini-la: acrescente em
   `montarAmbiente` (`scripts/lib/ambiente.mjs`), que grava `.balcao/env`. Senão, o padrão basta.
3. Passe o valor pela composição ou por `main.ts`; ninguém mais lê config.
4. No front, a variável precisa do prefixo `VITE_` e é lida só em `web/src/config/` (configuração do
   servidor do Vite, como porta e host, fica em `web/vite.config.ts`).
5. Documente em [ambiente.md](ambiente.md#variáveis-de-ambiente) e, se for de uso manual, em
   `api/.env.example`.

**Uma tela nova no front:** página em `web/src/pages/`, rota em `web/src/main.tsx`, chamada HTTP em
`web/src/api/` usando `apiFetch` (`web/src/api/client.ts`), componente reaproveitável em
`web/src/components/`, CSS em `web/src/styles.css` (sem biblioteca de componentes).

## Erros de domínio → respostas HTTP

- Um padrão só: o serviço lança `DomainError(code, message)` (`api/src/domain/errors.ts`). O `code` é
  uma união fechada, `DomainErrorCode`:

  | Código | Status |
  |---|---|
  | `validation_error` | 422 |
  | `forbidden` | 403 |
  | `not_found` | 404 |
  | `invalid_transition` | 409 |
  | `file_too_large` | 413 |
  | `unsupported_type` | 415 |
  | `email_taken` | 409 |
  | `invalid_credentials` | 401 |
  | `unauthorized` | 401 |
  | `db_unavailable` | 503 |

- O mapa é `Record<DomainErrorCode, number>` em `api/src/http/errors.ts`: **código novo** se acrescenta
  na união e no mapa; esquecer o mapa não compila (G1). Teste: `api/src/http/errors.test.ts`.
- `errorHandler` (`api/src/http/errors.ts`) responde `{ "error": <code>, "message": <message> }`. Fora do domínio, ele mesmo
  traduz: erro do multer → 422 `validation_error`; JSON inválido → 400 `bad_request`; qualquer outro →
  500 `internal_error` (e o erro vai para o log da API).
- Rota não monta resposta de erro: em `api/src/http/routes/` o erro sai só por `DomainError` (inclusive
  o 503 `db_unavailable` da saúde, lançado por `api/src/http/routes/health.ts`), e a [R6](gates.md#r6)
  barra o resto.
- Respostas diretas, que não passam por `DomainError` (fora de `routes/`): 401 `unauthorized` de token
  ausente, inválido, com claims fora do formato ou de usuário que não existe mais, e 403 `forbidden` de papel (`api/src/http/middlewares/auth.ts`), 404 `not_found`
  de rota inexistente (`notFoundHandler`). Todas no mesmo formato.

## Autenticação

`createAuth(jwtSecret, userExists)` devolve `signToken` (JWT com `sub` e `role`, validade de 8 h) e
`requireAuth`, que preenche `req.user` (`CurrentUser`, tipado por augmentation em
`api/src/http/express.d.ts`, lido só atrás de `requireAuth`). `requireRole(...papéis)` responde 403.
Papéis: `customer`, `agent`, `admin` (`ROLES` em `api/src/domain/ticket.ts`).

O que `requireAuth` confere, em ordem (exceção decidida pelo dono, spec 20; registro em
[pontos-em-aberto.md](pontos-em-aberto.md#mudanças-de-comportamento-decididas-pelo-dono)):

1. Cabeçalho `Bearer`; sem ele, 401 "Token ausente".
2. `jwt.verify` com o segredo; e as claims: `sub` string não vazia e `role` um dos `ROLES`. Falhou
   qualquer um: 401 `{ "error": "unauthorized", "message": "Token inválido" }`.
3. O usuário do `sub` ainda existe: `userExists(id)`, uma consulta ao banco por requisição
   autenticada. Não existe: o mesmo 401 "Token inválido" (inclusive em `GET /api/auth/me`).
4. A consulta que rejeita (banco fora) não vira 401: vai por `next(err)` ao tratador central, 500
   `internal_error`. O Express 4 não captura rejeição de middleware assíncrono; a captura é explícita.

O middleware não importa repositório nem `@prisma/client` (G4): `userExists` é
`AuthService.userExists`, embrulhado em função por `createApiServices` (`api/src/composition.ts`) e
passado por `main.ts` → `createApp` (`AppDeps.userExists`) → `createAuth`. O papel continua vindo do
token: um papel mudado no banco só vale no próximo login. Teste pelo app:
`api/src/http/middlewares/auth.test.ts`.

## Worker de triagem

- `api/src/jobs/triage-worker.ts` chama `TriageService.runOnce()` e agenda a próxima rodada com
  `setTimeout` (`TRIAGE_INTERVAL_MS`, 2 s na subida). Erro numa rodada vai para o log e o laço segue.
- `runOnce()` pega até 10 chamados com triagem `pending`, do mais antigo ao mais novo, e chama o
  classificador injetado: sucesso grava categoria, prioridade e `triageStatus: done`; erro grava `failed`.
- O classificador vem de `api/src/integrations/ai-client.ts`. No modo fake (padrão), classifica por
  palavras-chave e falha de propósito quando o título contém `[falha-ia]` (para testar o caminho de
  falha). Só `AI_MODE=openai` com `OPENAI_API_KEY` usa a OpenAI (nunca exercitado; ver pendências).
- O worker não fala com a API: só com o banco, por um cliente Prisma próprio criado pela composição
  (`createTriageService`). Se ele cair, os chamados ficam "Em triagem"; o log está em
  `.balcao/logs/worker.log` e `./scripts/up.sh` o reinicia.

## Front (`web/src/`)

| Pasta | Papel |
|---|---|
| `web/src/config/` | `API_URL`, o único ponto que lê `import.meta.env` (G5) |
| `web/src/api/` | Chamadas HTTP com `fetch` (`apiFetch` em `web/src/api/client.ts`), tipos do contrato, token e usuário no `localStorage` |
| `web/src/pages/` | Telas (login, cadastro, lista, novo chamado, detalhe, estatísticas) |
| `web/src/components/` | `Layout`, `StatusBadge` |
| `web/src/utils/` | Rótulos e formatação |

- O que o código faz hoje: `main.tsx` importa `pages/` e `components/`; `pages/` importam `api/`,
  `components/`, `utils/` e, quando montam um endereço, `config/`; `components/` importam `api/` e
  `utils/`; `api/` importa `config/`. Nenhum gate impõe ordem interna no front além de G7, G8 e G9.
- Não há axios nem biblioteca de estado: `apiFetch` põe o token, e um 401 com token limpa o
  `localStorage`. `errorMessage(err)` (`web/src/api/client.ts`) devolve `err.message` ou `''`.
- **Tipos do contrato:** `web/src/api/tickets.ts`, `web/src/api/auth.ts` e `web/src/api/stats.ts` têm cópia própria dos tipos
  (datas como string). G8 proíbe importar de `api/`: mudou um tipo na API, mude o do front à mão. A
  deriva é pega pelo [teste de contrato do front](ambiente.md#teste-de-contrato-do-front), com a
  cópia no ar (não roda nos gates).

## Testes

| Onde | O quê | Como roda |
|---|---|---|
| `api/src/**/*.test.ts` (ao lado do código) | Unitários, sem banco | `cd api && npm test`; também no gate G3 |
| `api/test/integration/` | Repositórios contra um banco de teste | [ambiente.md](ambiente.md#testes-de-integração) |
| `blackbox/` | Contrato HTTP, contra a cópia no ar | [ambiente.md](ambiente.md#caixa-preta) |
| `scripts/contrato-front/contrato-front.mjs` | Tipos de `web/src/api/` contra as respostas da API, com a cópia no ar | [ambiente.md](ambiente.md#teste-de-contrato-do-front) |
| `scripts/lib/*.test.mjs`, `scripts/gates/*.test.mjs`, `scripts/contrato-front/*.test.mjs` | Scripts de subida, gates e teste de contrato do front | [ambiente.md](ambiente.md#testes-dos-scripts) |

## Decisões registradas

Decisões que orientam mudança futura (o que é só história fica no Git e em [gates.md](gates.md)).

- **Composição única** (`api/src/composition.ts`): o único ponto que junta repositórios concretos,
  integrações e serviços, e onde cada processo cria o seu cliente Prisma (`createPrismaClient`).
  Serviço novo, repositório novo ou integração nova entram por aqui. R5 vigia.
- **Rotas como fábricas** (`createXRoutes(deps)`) e auth por `createAuth(jwtSecret, userExists)`: nada de singleton
  nem de config lida dentro de `api/src/http/`.
- **IA injetada:** serviços recebem funções (`ReplyGenerator`, `Classifier`), não o cliente da
  integração. Trocar de provedor ou de modo é mudar a composição, não o serviço.
- **Validação nos serviços:** `AuthService` e `TicketService` recebem a entrada como `unknown` e a
  validam com zod; a ordem das validações e as mensagens fazem parte do contrato.
- **Ordem das validações do anexo:** 404 (chamado) → 422 (sem arquivo) → 413 (tamanho) → 415 (tipo);
  a rota só adapta o arquivo do multer (`toUploadedFile`). Mudar a ordem muda a resposta.
- **Tipos do contrato copiados no front** (`web/src/api/`): sem import de `api/` (G8), a deriva é risco
  aceito; tipo mudado na API, mude o do front à mão.
- Suspeitas de bug mantidas de propósito (o comportamento está congelado) e decisões em aberto:
  [pontos-em-aberto.md](pontos-em-aberto.md).
