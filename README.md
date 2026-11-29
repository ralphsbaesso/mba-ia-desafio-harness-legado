# Balcão

O Balcão é uma central de chamados: clientes abrem chamados, uma IA faz a triagem (categoria e
prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as
estatísticas. Por padrão a IA roda em modo fake (palavras-chave), sem chave. Este repositório é o
Balcão legado com um harness para agentes de código: subida e derrubada por cópia, gates de
arquitetura, hook de pre-commit e documentação para agentes.

| Parte | O que é |
|---|---|
| `api/` | API em Express + Prisma (Postgres) e o worker de triagem (`api/src/jobs/triage-worker.ts`), um processo separado |
| `web/` | Front em React + Vite |
| `blackbox/` | Suíte caixa-preta da API: o contrato, que não muda |
| `scripts/` | Subida (`scripts/up.sh`), derrubada (`scripts/down.sh`), gates (`scripts/gates.sh`) e exemplos de violação (`scripts/violacao.sh`) |
| `gates/violacoes/` | Exemplos de violação das regras próprias R1 a R8 |
| `kit-gates/` | Kit do repositório base que planta violações de G1 a G10 e confere se os gates barram |
| `.githooks/pre-commit` | Hook de tipos e lint |
| `AGENTS.md`, `CLAUDE.md`, `docs/` | Documentação para agentes e o detalhe de tudo que este README resume |

## Como rodar

### Pré-requisitos

Linux ou macOS com Git, Docker (com `docker compose`) e Node.js 22 ou superior (a versão exata está em
`.tool-versions`, para quem usa asdf). Nada mais: a subida confere o que falta e diz o quê. No Windows,
use o WSL.

### Subir, derrubar e rodar os gates

Na raiz do clone:

```bash
./scripts/up.sh             # sobe banco, API, worker e front desta cópia
./scripts/down.sh           # derruba; preserva banco, anexos e portas
./scripts/down.sh --purge   # derruba e apaga banco, anexos e estado da cópia
./scripts/gates.sh          # todas as regras (G1 a G10, R1 a R8); não precisa de nada no ar
./scripts/gates.sh --rapido # só tipos e lint (o que o hook roda)
```

A subida deixa banco, API, worker e front no ar com um comando só (dependências, migrations e seed
incluídas) e ativa o hook de pre-commit. Pode ser repetida sem derrubar antes, e é assim que API e
worker, que rodam sem watch, pegam código novo.

### O que a subida informa

O fim da saída traz os dados **desta** cópia: endereço da API, endereço do front, banco, pasta de
anexos e pasta de logs. Exemplo real de uma subida, com a pasta da cópia trocada por `<raiz-da-cópia>`
(portas, banco e identidade são os desta execução e variam: cada cópia recebe os seus, e numa máquina
com outra coisa na 4000 a API vai para outra porta):

```text
==> pré-requisitos
==> identidade da cópia
    balcao-mba-ia-desafio-harness-legado-06d22fcc48 em <raiz-da-cópia>
    Primeira subida desta cópia: instala dependências e pode baixar a imagem do Postgres; pode levar alguns minutos.
==> trava da cópia
==> encerrar processos anteriores da cópia
==> portas da API e do front
    API: porta 4000
    front: porta 5173
==> hook do Git
    hook de pre-commit ativo: core.hooksPath=.githooks (tipos e lint antes de cada commit, em todas as worktrees)
==> dependências (npm ci)
    api/: dependências em dia
    web/: dependências em dia
==> banco (Postgres da cópia)
    banco em 127.0.0.1:32828
==> Prisma: generate, migrate deploy e seed
    seed ok: admin@balcao.dev, agente@balcao.dev, cliente@balcao.dev
==> API, worker e front
    aguardando a API responder em http://127.0.0.1:4000/api/health (até 60 s)
    aguardando o front responder em http://127.0.0.1:5173/ (até 60 s)

Balcão no ar (balcao-mba-ia-desafio-harness-legado-06d22fcc48), em 15 s
  API:      http://localhost:4000
  Front:    http://localhost:5173
  Banco:    postgresql://balcao:balcao@127.0.0.1:32828/balcao
  Anexos:   <raiz-da-cópia>/.balcao/uploads
  Logs:     <raiz-da-cópia>/.balcao/logs
  Derrubar: ./scripts/down.sh (preserva banco e anexos; --purge apaga tudo)
  Contas:   admin@balcao.dev / Admin@123, agente@balcao.dev / Agente@123, cliente@balcao.dev / Cliente@123
Cada cópia tem as suas portas: use os endereços acima, não 4000/5173 de cabeça.
```

Abra o endereço da linha `Front:` e entre com uma das contas da seed. Anexos ficam na pasta da linha
`Anexos:` (dentro da cópia, em `.balcao/`, ignorada pelo Git) e a saída de cada processo, na de `Logs:`.
Para reler o endereço da API depois, sem subir de novo:

```bash
node scripts/lib/ambiente.mjs obter API_URL
```

### Duas cópias ao mesmo tempo

Cada clone ou worktree é uma cópia independente, com portas, banco, anexos e worker próprios. Com a
primeira no ar, a partir da raiz dela:

```bash
git worktree add ../copia-b
cd ../copia-b && ./scripts/up.sh
```

A segunda subida informa outros dados. Na execução que gerou o exemplo acima, com a primeira cópia
ocupando 4000 e 5173:

```text
Balcão no ar (balcao-copia-b-2fe361f0a2), em 19 s
  API:      http://localhost:4001
  Front:    http://localhost:5174
  Banco:    postgresql://balcao:balcao@127.0.0.1:32829/balcao
  Anexos:   <raiz-da-cópia-b>/.balcao/uploads
```

A worktree nasce do último commit: mudança não commitada na primeira cópia não vai junto. Cada cópia se
derruba na própria pasta, sem afetar a outra. Para descartar a segunda: na pasta dela,
`./scripts/down.sh --purge`; depois, de volta à primeira, `git worktree remove ../copia-b` e
`git branch -d copia-b` (o `git worktree add` criou essa branch).

### Suíte caixa-preta

A suíte `blackbox/` tem dependências próprias, que a subida não instala. Com a cópia no ar (o worker
também: triagem e estatísticas dependem dele), a partir da raiz, trocando `<API>` pela linha `API:` da
subida (ex.: `http://localhost:4000`):

```bash
cd blackbox && npm ci && API_URL=<API> npm test
```

Sempre passe `API_URL`: sem ela, a suíte usa um endereço padrão que pode ser de outra cópia. Resultado
esperado: 8 arquivos e 51 testes passando, contra qualquer uma das cópias.

Os tipos do front (`web/src/api/`) se conferem com as respostas da API, também com a cópia no ar, por
`API_URL=<API> node scripts/contrato-front/contrato-front.mjs` ([detalhes](docs/ambiente.md#teste-de-contrato-do-front)).

Mais sobre o ambiente (o que fica em `.balcao/`, variáveis, testes de integração, problemas comuns):
[docs/ambiente.md](docs/ambiente.md). Porta ocupada não é problema: a subida escolhe outra e diz qual;
nunca encerre o processo que está nela, ele pode ser de outra cópia.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`./scripts/gates.sh` roda todas as verificações, mesmo quando uma falha, e termina com uma linha
`<ID> <arquivo>` por violação (dependência sem uso traz também o nome dela) e `gates ok` ou o resumo.
Sai com 0 só sem violação (sem Node.js 22 no `PATH`, recusa com código 4 antes de verificar
qualquer coisa). Não precisa de ambiente no ar; instala as dependências com `npm ci` se
faltarem. A saída bruta de cada ferramenta fica na pasta `.balcao/` da cópia. Detalhe de cada regra (o que
pega, o que fica de fora e por quê, como reproduzir): [docs/gates.md](docs/gates.md), âncora = ID em
minúsculas (ex.: `docs/gates.md#g6`).

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` (+ ESLint para diretivas `@ts-*`) |
| G2 | Lint sem erro nem warning (sem variável/import sem uso, sem `any`) | ESLint + typescript-eslint |
| G3 | Testes unitários da API passam | vitest |
| G4 | `api/src/http/` não importa Prisma nem repositórios | dependency-cruiser |
| G5 | Ambiente só lido em `api/src/config/` e `web/src/config/` | ESLint (regra própria) |
| G6 | Serviço não conhece HTTP (`express`, `multer`, `api/src/http/`) | dependency-cruiser + ESLint |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | O front não importa nada de `api/` | dependency-cruiser |
| G9 | Nenhum ciclo de import | dependency-cruiser |
| G10 | Nada sem uso (arquivo, export, dependência) | knip + dependency-cruiser + ESLint |
| R1 | Sem endereço fixo (`localhost`, `127.0.0.1`, `/tmp`...) fora da config | ESLint (regra própria) |
| R2 | `PrismaClient` só instanciado em `api/src/repositories/` | ESLint (regra própria) |
| R3 | Nenhum comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) | verificador Node |
| R4 | Todo `AGENTS.md` com no máximo 60 linhas e só citando caminho e script npm que existem | verificador Node |
| R5 | Fronteiras da composição: integração, fábrica do cliente Prisma e express | dependency-cruiser |
| R6 | Rota (`api/src/http/routes/`) não monta resposta de erro: erro sai por `DomainError` | ESLint (regra própria) |
| R7 | Registro de incidentes conferido: cada entrada na tabela, e o hash existe, é ancestral de `HEAD` e altera o arquivo-chave | verificador Node (Git) |
| R8 | Sem asserção que burla o compilador (`as never`, `as unknown as T`), em código e teste de `api/` e `web/` | ESLint (regra própria) |

Nenhuma regra se desliga por comentário (`noInlineConfig` no ESLint, e R3 acusa a diretiva), e uma
guarda de cobertura acusa qualquer arquivo de `api/src` ou `web/src` que uma ferramenta deixou de
analisar. Num clone raso (`git clone --depth 1`) a R7 não tem o histórico para conferir os hashes:
avisa (`git fetch --unshallow` para conferir), confere só o formato do registro e não reprova.

### Regras próprias: motivação

- **R1:** endereços e caminhos fixos no código (CORS, front, anexos em `/tmp`) impediam duas cópias juntas, e o G5 não os pega.
- **R2:** o worker do legado criava o próprio `PrismaClient`, por fora da camada de dados e da config.
- **R3:** silenciar a regra é a saída mais barata para um agente; a proibição vira mecânica, sem depender do lint.
- **R4:** o `CLAUDE.md` legado citava script e pastas que não existem; o `AGENTS.md` só vale curto e verdadeiro.
- **R5:** a composição (`api/src/composition.ts`) é o único ponto de montagem; sem gate, um serviço voltaria a importar a integração.
- **R6:** a rota da saúde respondia 503 à mão; um `res.status(4xx)` solto numa rota tira o erro do formato `{error, message}` e do mapa de status, sem nenhum gate perceber.
- **R7:** o registro de incidentes só vale se cada hash citado existir e contiver a mudança; a conferência era manual, e um hash errado ou um histórico reescrito passaria sem ninguém ver.
- **R8:** cinco testes da API montavam falsos com `as unknown as`, e um `as never` em teste passou sem gate; o falso compila mesmo quando a assinatura real muda, e o teste passa a mentir.

### Regras próprias: aplicar o exemplo de violação

Cada regra própria tem um exemplo versionado em `gates/violacoes/`, que cria um arquivo novo (nunca
edita arquivo versionado), com uma exceção: o da R7, cuja regra é sobre um documento que já existe,
acrescenta uma entrada ao fim de `docs/incidentes.md`, e o `desfazer` a retira. Com `R1` (troque pelo
ID de qualquer uma, de `R1` a `R8`), a partir da raiz:

```bash
./scripts/violacao.sh R1 aplicar
./scripts/gates.sh
./scripts/violacao.sh R1 desfazer
```

O `aplicar` planta o arquivo; os gates falham com a linha `<ID> <arquivo plantado>` da regra e, nos
exemplos de código (R1, R2, R3, R5 e R6), também um `G10` do mesmo arquivo (arquivo novo sem uso); no da R3
sai ainda um `G1`, da diretiva; no da R7, só `R7 docs/incidentes.md`; no da R8 (um teste, que o knip
tem como entrada), só a linha `R8`. O `desfazer` apaga o que o exemplo
criou (ou retira o acréscimo), e o `git status` volta ao que era. Aplique um exemplo por vez.

| ID | Exemplo | O que planta |
|---|---|---|
| R1 | `gates/violacoes/R1-endereco-fixo-no-front/` | Um arquivo em `web/src/api/` com o endereço da API fixo, como o legado fazia |
| R2 | `gates/violacoes/R2-prisma-client-no-worker/` | Um job em `api/src/jobs/` com cliente Prisma próprio |
| R3 | `gates/violacoes/R3-supressao-de-tipo/` | Um serviço com `@ts-ignore` escondendo erro de tipo |
| R4 | `gates/violacoes/R4-agents-md-com-caminho-inexistente/` | Um `AGENTS.md` em `api/prisma/` que cita um script inexistente |
| R5 | `gates/violacoes/R5-servico-importa-integracao/` | Um serviço que importa o tipo da integração de IA |
| R6 | `gates/violacoes/R6-rota-responde-erro-a-mao/` | Uma rota em `api/src/http/routes/` que responde 503 à mão |
| R7 | `gates/violacoes/R7-entrada-sem-tabela-e-commit-errado/` | Uma entrada ao fim de `docs/incidentes.md` sem linha na tabela e com um commit que não altera o arquivo-chave |
| R8 | `gates/violacoes/R8-falso-de-teste-com-dupla-assercao/` | Um teste em `api/src/services/` com um `TicketService` falso de um método só, passado por `as unknown as` |

### Kit de teste dos gates (G1 a G10)

O `kit-gates/` planta violações de G1 a G10, uma por vez, roda os gates, confere a linha `<ID> <arquivo>`
e desfaz tudo. Exige `git status` limpo (recusa rodar com pendências) e dependências instaladas (rode a
subida ou os gates uma vez antes):

```bash
bash kit-gates/verificar.sh . "./scripts/gates.sh"
```

Resultado esperado: `barrada` em todas as violações e código de saída 0. Detalhes em
`kit-gates/README.md`.

### Hook de pre-commit

`.githooks/pre-commit` roda `./scripts/gates.sh --rapido` (tipos e lint em `api/` e `web/`: G1, G2 e o
que o mesmo lint acusa, G5, G6, G10, R1, R2, R6 e R8) e bloqueia o commit se algo falhar, com a lista
`<ID> <arquivo>`. É ativado pela subida (`git config core.hooksPath .githooks`); num clone novo, antes
da primeira subida, não há hook. O hook só roda com a identidade do Git configurada (`user.name` e
`user.email`): sem ela, o `git commit` para antes, em "Author identity unknown", e a subida avisa. Detalhe
em [docs/gates.md](docs/gates.md#hook-de-pre-commit).

**Atenção:** `core.hooksPath` é configuração do repositório inteiro, não de uma worktree: vale para
todas as worktrees e, enquanto estiver configurado, os hooks que você tinha em `.git/hooks/` não rodam.
Um `core.hooksPath` global (Husky, ferramenta corporativa) não é alterado: só deixa de valer nesta
cópia, e a primeira subida avisa.
Para desfazer (a próxima `./scripts/up.sh` ativa de novo):

```bash
git config --unset core.hooksPath
```

## Decisões

### Como as cópias foram isoladas

- **Identidade:** derivada do caminho da cópia; é o nome do projeto do Compose (container e volume próprios).
- **Portas:** API e front procuram porta livre a partir de 4000 e 5173; o banco recebe porta do Docker, só em `127.0.0.1`.
- **Banco, anexos e worker:** um Postgres por cópia, anexos na pasta `.balcao/` da cópia, um worker por banco.
- **Front ↔ API:** o front recebe a API da própria cópia, e o CORS só aceita o front da própria cópia.
- **Processos:** a derrubada encerra só o que a subida registrou, nunca por nome ou porta.

Detalhe em [docs/ambiente.md](docs/ambiente.md#isolamento-por-cópia).

### Como as violações que já existiam foram corrigidas

Guiadas pela saída dos gates, sem afrouxar regra nem mudar a API (caixa-preta 51 de 51 a cada etapa):

- **G1, G2:** `any` trocados por tipos reais; variáveis e imports sem uso removidos.
- **G3:** testes unitários adaptados às novas assinaturas, cobrindo as mesmas regras.
- **G4, R2:** rotas recebem serviços prontos de `api/src/composition.ts`; o worker deixou de criar `PrismaClient`.
- **G5, R1:** ambiente e endereços fixos centralizados em `api/src/config/` e `web/src/config/`.
- **G6:** serviços lançam `DomainError` em vez de `HttpError`; `api/src/http/errors.ts` traduz para o mesmo status.
- **G7:** a sugestão de resposta usa `api/src/integrations/ai-client.ts`, injetada como função.
- **G8:** o front ganhou tipos próprios do contrato em vez de importar de `api/`.
- **G9:** ciclo entre `ticket-service` e `notification-service` desfeito movendo `formatTicketRef` para `api/src/domain/`.
- **G10:** removidos arquivo, exports e dependências sem uso (como `lodash` e `axios`).
- **R3:** não havia supressão; a regra garante que a correção não foi feita assim.

### O que mudou na documentação para agentes

- **`AGENTS.md`** virou um índice com no máximo 60 linhas: como subir, derrubar e rodar os gates, as
  contas da seed, as regras de camada, o processo e onde está o detalhe. A R4 confere a cada execução
  dos gates que ele continua curto e que todo caminho e script npm citados existem.
- **`CLAUDE.md`** deixou de ter regras próprias e só importa o `AGENTS.md`. O legado mandava rodar
  comando que não existe, descrevia pastas inexistentes e mandava matar o processo de porta ocupada; cada
  afirmação dele foi conferida em [docs/auditoria-claude-md.md](docs/auditoria-claude-md.md).
- **`docs/`** guarda o detalhe, com um índice: [docs/ambiente.md](docs/ambiente.md) (subida, isolamento,
  variáveis, problemas comuns), [docs/arquitetura.md](docs/arquitetura.md) (camadas e onde entra cada
  tipo de código novo), [docs/gates.md](docs/gates.md) (cada regra), specs e tarefas que guiaram o
  trabalho, [docs/pontos-em-aberto.md](docs/pontos-em-aberto.md) (limites aceitos e mudanças na API; hoje sem decisão pendente) e
  [docs/linha-de-base.md](docs/linha-de-base.md) (o legado medido antes de qualquer mudança).

## Registro de incidentes

Os erros reais dos agentes durante o trabalho, a mudança no harness que impede cada um de se repetir e o
hash do commit dela estão em [docs/incidentes.md](docs/incidentes.md). A R7 confere a cada execução dos
gates que cada hash existe, é ancestral de `HEAD` e altera o arquivo-chave citado.

## Sobre este repositório

Este repositório é a entrega de um desafio de curso: o desafio de Harness Engineering do MBA em
Engenharia de Software com IA. O enunciado está em `ENUNCIADO.md`. A documentação completa (specs,
tarefas, ambiente, arquitetura, gates, auditoria, incidentes e pendências) está indexada em
[docs/INDEX.md](docs/INDEX.md).
