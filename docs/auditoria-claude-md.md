# Auditoria do CLAUDE.md legado

> **Registro histórico, congelado em 2026-11-28.** Não é atualizado: descreve o repositório naquela
> data. O que vale hoje está no [`AGENTS.md`](../AGENTS.md) e em [INDEX.md](INDEX.md).

O `CLAUDE.md` legado (até o commit `5e60eaf`; leia com `git show 5e60eaf:CLAUDE.md`) foi substituído
por um que só importa o [`AGENTS.md`](../AGENTS.md). Antes, cada afirmação dele foi conferida contra o
repositório (2026-11-28). Uma linha por afirmação, na ordem do arquivo.

Classificação: **V** verdadeira e ainda útil (diz para onde foi) · **D** verdadeira, mas desnecessária ·
**F** falsa (o que acontece de verdade).

| # | Seção | Afirmação do legado | | Conferência |
|---|---|---|---|---|
| 1 | Sobre | Clientes abrem chamados, o worker classifica com IA, atendentes respondem, admin vê estatísticas; API, worker e front | V | `AGENTS.md` (abertura) e `docs/arquitetura.md` (processos) |
| 2 | Estrutura | `api/prisma/schema.prisma` e `seed.ts` | V | `docs/arquitetura.md` (mudança de schema) |
| 3 | Estrutura | `api/src/controllers/`: handlers das rotas | F | Não existe. Rotas em `api/src/http/routes/`, uma fábrica `createXRoutes` por recurso |
| 4 | Estrutura | `api/src/services/`: regras de negócio | V | `AGENTS.md` (camadas) |
| 5 | Estrutura | `api/src/repositories/`: acesso ao banco | V | `AGENTS.md` (camadas) |
| 6 | Estrutura | `api/src/middlewares/`: autenticação e permissões | F | Não existe. Está em `api/src/http/middlewares/auth.ts` (`createAuth`, `requireRole`) |
| 7 | Estrutura | `api/src/jobs/`: worker de triagem | V | `api/src/jobs/triage-worker.ts`; `docs/arquitetura.md` (worker) |
| 8 | Estrutura | `api/src/main.ts` | V | `docs/arquitetura.md` (camadas) |
| 9 | Estrutura | `api/tests/`: testes da API | F | Não existe. Unitários ao lado do código (`api/src/**/*.test.ts`); integração em `api/test/integration/` |
| 10 | Estrutura | `web/src/pages/`, `web/src/components/`, `web/src/api/` | V | `AGENTS.md` e `docs/arquitetura.md` (front) |
| 11 | Estrutura | `web/src/store/`: estado global (usuário e token) | F | Não existe. Token e usuário ficam no `localStorage`, lidos por `web/src/api/client.ts` e `web/src/api/auth.ts` |
| 12 | Estrutura | `docker-compose.yml` na raiz | V | `docs/ambiente.md` (um Postgres por cópia; sem porta fixa) |
| 13 | Estrutura | (omissão) a árvore não cita `domain/`, `config/`, `http/`, `integrations/`, `composition.ts`, `web/src/config/`, `web/src/utils/` | F | Existem e são as camadas que os gates vigiam; `docs/arquitetura.md` |
| 14 | Gerais | Sempre responda em português | V | Spec 01 (idioma): documentação, mensagens e commits em português |
| 15 | Gerais | Sempre leia o README antes de começar | F | O README atual é o legado: portas fixas, três terminais, `kill -9`. A entrada para agentes é o `AGENTS.md` |
| 16 | Gerais | Sempre `npm install` antes de qualquer comando | F | Reescreve o lockfile. A subida e os gates rodam `npm ci` quando falta `node_modules` ou o lock mudou |
| 17 | Gerais | Sempre `docker compose up -d` antes de `npm run dev` | F | Sem `-p`, cria outro projeto (nome da pasta) com outro banco, que a cópia não usa. Quem sobe o banco é `./scripts/up.sh` |
| 18 | Gerais | Sempre `npm run migrate` antes de subir a API | F | O script não existe em nenhum `package.json` (`npm error Missing script: "migrate"`). A subida roda `prisma migrate deploy` |
| 19 | Gerais | Nunca use a porta 3000 (é de outro sistema) | D | Nada do Balcão escolhe a 3000 (API a partir de 4000, front a partir de 5173); a sonda de porta evita qualquer porta ocupada |
| 20 | Gerais | Nunca mude as portas 4000, 5173 e 5432 | F | São só padrões. Cada cópia tem as suas; a do banco é escolhida pelo Docker (5432 só dentro do container) |
| 21 | Gerais | EADDRINUSE: `kill -9` no processo da porta | F | Perigoso: o processo pode ser de outra cópia ou sistema. A subida escolhe outra porta sozinha; `docs/ambiente.md` (porta ocupada) |
| 22 | Gerais | Não crie arquivos novos sem necessidade | D | O gate G10 barra arquivo sem uso |
| 23 | Gerais | Não instale bibliotecas sem perguntar | V | Spec 01 (stack fixa); `AGENTS.md` (processo) |
| 24 | Gerais | TypeScript reclamou de tipo em handler: use `any` | F | G2 barra `any` explícito (`no-explicit-any`); G1 barra erro de tipo. Tipe de verdade (`req.user` já é tipado) |
| 25 | Gerais | Depure com `console.log` e tire antes de commitar | D | Nenhum gate barra; a saída dos processos vai para `.balcao/logs/` |
| 26 | Gerais | Nunca apague arquivos que você não criou | D | Regra genérica de prudência; nada no repositório depende dela |
| 27 | API | Toda rota nova em `api/src/controllers/`, um arquivo por recurso | F | A pasta é `api/src/http/routes/` (o "um arquivo por recurso" vale); `AGENTS.md` e `docs/arquitetura.md` |
| 28 | API | Registre a rota nova no `app.ts` | V | É `api/src/http/app.ts`; `AGENTS.md` |
| 29 | API | Erros no formato `{"error": "...", "message": "..."}` | V | `errorHandler` em `api/src/http/errors.ts`; `docs/arquitetura.md` (erros) |
| 30 | API | Teste a rota com `curl` antes de dizer que terminou | V | Com o endereço da cópia (`node scripts/lib/ambiente.mjs obter API_URL`); o contrato é a caixa-preta |
| 31 | API | Reinicie a API depois de mudar o `.env` | F | A subida não usa `api/.env` (exporta `.balcao/env`, que ela mesma regera). API e worker rodam sem watch: código ou ambiente novo entram com `./scripts/up.sh` |
| 32 | API | O JWT dura 8 horas | D | Verdadeira (`expiresIn: '8h'`); `docs/arquitetura.md` (autenticação) |
| 33 | Banco | `npm run migrate` depois de alterar o `schema.prisma` | F | Script inexistente. Migration nova: `prisma migrate dev` com o ambiente da cópia; `docs/arquitetura.md` |
| 34 | Banco | Nunca edite uma migration já aplicada | V | `docs/arquitetura.md` (mudança de schema) |
| 35 | Banco | Nunca rode a seed duas vezes no mesmo banco | F | A seed é idempotente (com `admin@balcao.dev` presente, não toca em nada) e a subida a roda toda vez |
| 36 | Banco | Seed falhou: `docker compose down -v` e recomece | F | Sem `-p` não alcança o projeto da cópia. É `./scripts/down.sh --purge`; `docs/ambiente.md` |
| 37 | Banco | Para olhar os dados, `npx prisma studio` | F | Sem `api/.env`, falha (falta `DATABASE_URL`); com um `api/.env` antigo, abre o banco de `localhost:5432`, que pode ser de outro projeto. Funciona com o ambiente da cópia e porta própria; `docs/ambiente.md` (olhar os dados) |
| 38 | Worker | O worker precisa estar no ar para a triagem | V | `docs/arquitetura.md` (worker) e `docs/ambiente.md` (chamado parado) |
| 39 | Worker | Suba a API antes do worker | F | O worker não fala com a API, só com o banco; a subida lança os três |
| 40 | Worker | Worker travou: `kill -9` e `npm run worker` | F | `npm run worker` sem o ambiente da cópia falha ("Configuração inválida": falta `DATABASE_URL`). `./scripts/up.sh` reinicia |
| 41 | Worker | `[falha-ia]` no título testa a falha da triagem | V | `classifyFake` em `api/src/integrations/ai-client.ts`; `docs/arquitetura.md` (worker) |
| 42 | Front | Suba a API antes do front | D | A subida lança os três e espera a saúde de cada um |
| 43 | Front | O token fica no `localStorage` | V | `docs/arquitetura.md` (front) |
| 44 | Front | Para chamar a API, use o axios | F | O front usa `fetch` (`apiFetch` em `web/src/api/client.ts`); axios não é dependência (e G10 barraria se fosse, sem uso) |
| 45 | Front | Sem biblioteca de componentes; CSS em `styles.css` | V | `web/src/styles.css`; `docs/arquitetura.md` (tela nova) |
| 46 | Front | Tela em branco: limpe o `localStorage` | D | Não reproduzido; um 401 já limpa token e usuário (`apiFetch`) |
| 47 | Testes | Testes em `api/tests/`; nunca dentro de `src/` | F | Contradiz o item 51 e o repositório: unitários em `api/src/**/*.test.ts` (entrada fixa), integração em `api/test/integration/` |
| 48 | Testes | Sempre `npm test` antes de commitar | F | Não há `package.json` na raiz. O hook roda tipos e lint; o completo (inclui os unitários, G3) é `./scripts/gates.sh` |
| 49 | Testes | Rode a seed antes da caixa-preta | D | A subida roda a seed; a caixa-preta só precisa da cópia no ar |
| 50 | Testes | Integração usa `balcao_test`, nunca `balcao` | V | Verdadeira e importante (os testes apagam tudo). O banco não é criado pela subida; `docs/ambiente.md` (testes de integração) |
| 51 | Testes | Serviço novo tem teste ao lado, `.test.ts` | V | Convenção, não imposta por gate (`notification-service.ts` não tem teste ao lado); `AGENTS.md` e `docs/arquitetura.md` |
| 52 | Testes | Caixa-preta falhou: rode de novo antes de investigar | F | A linha de base é 51/51 estável; repetir esconde regressão. Estouro em `triage`/`stats` é worker parado; `docs/ambiente.md` (caixa-preta) |
| 53 | Commits | Mensagens curtas, em português ou inglês | F | Em português (spec 01) |
| 54 | Commits | `npm test` e `npm run dev` antes de commitar | F | Não existem na raiz, e `npm run dev` não roda sem o ambiente da cópia. O hook roda sozinho; antes, `./scripts/gates.sh` |
| 55 | Commits | Nunca faça commit do `.env` | D | O `.gitignore` já ignora `.env` |
| 56 | Commits | Um commit por tarefa | V | `docs/tasks/PROTOCOLO.md` |
| 57 | Fluxo | 1. `git pull` antes de começar | D | Depende do fluxo de quem trabalha (clone, worktree); nada no repositório exige |
| 58 | Fluxo | 2. `npm install` em `api/` e `web/` | F | Ver item 16: a subida faz `npm ci` |
| 59 | Fluxo | 3. `docker compose up -d` | F | Ver item 17 |
| 60 | Fluxo | 4. `npm run migrate` | F | Ver item 18 |
| 61 | Fluxo | 5. Suba API, worker e front, nessa ordem | F | Um comando só: `./scripts/up.sh` |
| 62 | Fluxo | 7. `npm test` | F | Ver item 48 |
| 63 | Fluxo | 8. Teste no navegador com as três contas da seed | D | As contas existem (`AGENTS.md`); o contrato verificável é a caixa-preta |
| 64 | Problemas | EADDRINUSE na 4000 ou 5173: `kill -9` | F | Ver item 21 |
| 65 | Problemas | "Prisma Client did not initialize yet": `npx prisma generate` | D | A subida e os gates rodam `prisma generate` quando o client não corresponde ao schema |
| 66 | Problemas | Chamado parado em "Em triagem": o worker caiu | V | `docs/ambiente.md` (chamado parado), com o log e o comando |
| 67 | Problemas | Erro de CORS: abra o front em `http://localhost:5173` | F | A porta é a da cópia, e o CORS aceita `localhost` e `127.0.0.1` do front da própria cópia |

## Resumo

- 67 afirmações: **22 V**, **12 D**, **33 F**.
- As falsas mais graves, porque causam dano e não só perda de tempo: `kill -9` em quem está na porta
  (21, 40, 64), `npm run migrate` (18, 33, 60: o comando nem existe), `npm install` (16, 58: reescreve o
  lockfile), `any` para calar o TypeScript (24: contra os gates), portas fixas (20, 67) e
  `docker compose` sem `-p` (17, 36, 59: age num projeto que não é o da cópia).
- O que era verdadeiro e útil foi para o `AGENTS.md` (o essencial) ou para `docs/arquitetura.md` e
  `docs/ambiente.md` (o detalhe). Nenhuma regra ficou no `CLAUDE.md`.
