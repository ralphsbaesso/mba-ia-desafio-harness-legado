# Linha de base do legado

Data: 2026-11-27 · Código medido: o do commit `e515681` (`api/`, `web/` e `blackbox/` sem nenhuma alteração)

Este documento registra o Balcão subido uma vez pelo `README.md` legado, antes de qualquer mudança no código. A partir daqui, "a API funciona como antes" quer dizer que os mesmos testes da caixa-preta continuam passando (ver [spec 01](specs/01-visao-geral.md)).

## Ambiente

- Node `v22.23.5`, fixado em `.tool-versions` (asdf).
- Docker com `docker compose`, imagem `postgres:16`.
- Dependências instaladas com `npm ci`, e não com `npm install` como diz o README. Assim os `package-lock.json` não são reescritos.
- Nenhum arquivo de `api/`, `web/` ou `blackbox/` foi alterado.

## Comandos usados

Na ordem do README, a partir da raiz:

```bash
docker compose up -d
cd api && npm ci && cp .env.example .env
npx prisma migrate deploy && npm run seed      # seed ok: admin, agente, cliente
npm run dev                                    # API em segundo plano, porta 4000
npm run worker                                 # worker em segundo plano (em api/)
cd ../web && npm ci && npm run dev             # front em segundo plano, porta 5173
curl http://localhost:4000/api/health          # {"status":"ok","db":"ok"}
cd ../blackbox && npm ci && npm test           # caixa-preta contra http://localhost:4000
cd ../api && npm test                          # unitários
```

Derrubada: os três processos foram encerrados pelo grupo de processo (SIGTERM), depois `docker compose down -v` (container, rede e volume `pgdata` removidos) e `rm api/.env`. Também foi removido o diretório `/tmp/balcao/uploads`, criado pelos testes de anexo. Depois disso, `docker ps` não mostrou nenhum container do Balcão e as portas 4000, 5173 e 5432 ficaram livres.

## Resultado

### Caixa-preta (`blackbox/`)

**8 arquivos e 51 testes: 51 passam e 0 falham.** Duração de 22,97 s, com `--no-file-parallelism`.

| Arquivo | Passam | Falham |
|---|---|---|
| `tests/auth.test.ts` | 8 | 0 |
| `tests/tickets.test.ts` | 11 | 0 |
| `tests/lifecycle.test.ts` | 13 | 0 |
| `tests/attachments.test.ts` | 6 | 0 |
| `tests/triage.test.ts` | 5 | 0 |
| `tests/stats.test.ts` | 3 | 0 |
| `tests/suggest.test.ts` | 4 | 0 |
| `tests/health.test.ts` | 1 | 0 |
| **Total** | **51** | **0** |

Este é o contrato. Qualquer mudança posterior precisa manter os 51 testes passando. Para comparar teste a teste, e não só pela contagem, rode `npm test -- --reporter=verbose` em `blackbox/`. A suíte depende do worker no ar e da IA em modo fake: estouro de tempo em `triage` ou `stats` costuma ser worker parado, não regressão.

### Unitários (`api/`, `npm test`)

**4 arquivos e 33 testes: 33 passam e 0 falham.** Não precisam de banco.

| Arquivo | Passam | Falham |
|---|---|---|
| `src/services/ticket-service.test.ts` | 14 | 0 |
| `src/integrations/ai-client.test.ts` | 12 | 0 |
| `src/services/attachment-service.test.ts` | 4 | 0 |
| `src/services/auth-service.test.ts` | 3 | 0 |
| **Total** | **33** | **0** |

### Não executado

- Testes de integração (`npm run test:integration`): ficaram fora do escopo da linha de base. Eles exigem criar e migrar o banco `balcao_test` à mão (ver abaixo).
- Uso do front no navegador: só foi verificado que o Vite respondeu `200` em `http://localhost:5173/`.

## Dores observadas no legado

### O que exige ação manual

- **Três terminais e uma ordem fixa.** Banco, API, worker e front sobem um por um, cada um num terminal, na ordem do README. Não existe um comando que suba tudo, espere ficar saudável e informe os endereços.
- **Não existe comando de derrubada.** O README não diz como encerrar o ambiente. Na prática, é preciso parar cada terminal e rodar `docker compose down -v` por conta própria.
- **O `.env` é copiado à mão** (`cp .env.example .env`), e `api/.env` fica no disco depois.
- **Migrations e seed são passos manuais.** A seed não é idempotente: se rodar duas vezes, falha com "Unique constraint failed", e o único caminho documentado é apagar o volume (`down -v`) e começar de novo.
- **A integração tem preparo manual.** O banco `balcao_test` é criado com `psql` dentro do container e migrado com um `DATABASE_URL` digitado na linha de comando.
- **O README manda usar `npm install`**, que pode reescrever o lockfile. Nesta execução foi usado `npm ci`.

### O que trava ou pode travar

- **Não há espera pelo banco.** O passo 3 (`migrate deploy`) roda logo depois do `docker compose up -d`, e o compose não tem healthcheck. Aqui funcionou porque houve uma pausa de 3 s, mas sem ela a migration pode falhar com o Postgres ainda iniciando.
- **Portas fixas sem alternativa.** As portas 4000, 5173 (com `port: 5173` em `web/vite.config.ts`) e 5432 (no `docker-compose.yml`) são fixas. Duas cópias do projeto, ou um Postgres local, colidem. Para porta ocupada, o README manda `kill -9` no processo que estiver nela, mesmo sem saber de quem ele é. Nesta execução as portas estavam livres e nenhum processo de terceiros foi tocado. Um container que não é do Balcão (`sdoc`, em 127.0.0.1:3333) estava rodando e ficou como estava.
- **O worker é um processo separado e não é supervisionado.** Se ele não estiver no ar, os chamados ficam "Em triagem" para sempre e os testes `triage.test.ts` e `stats.test.ts` falham ou esperam até estourar o tempo. Nada avisa que o worker caiu.
- **`tsx watch` cria uma árvore de processos** (npm → sh → tsx → node → esbuild). Matar só o PID do `npm` pode deixar filhos vivos. Foi preciso encerrar o grupo de processo inteiro.
- **A rota de saúde é `/api/health`, e não `/health`.** `GET /health` responde 404. Isso não está documentado no README.

### Endereços e caminhos fixos

| Onde | Valor fixo |
|---|---|
| `api/src/http/app.ts` | CORS só aceita `http://localhost:5173` (não aceita `127.0.0.1`) |
| `api/src/main.ts` | Porta padrão `4000` e log com `http://localhost:` fixo |
| `web/src/api/client.ts` | `http://localhost:4000` como padrão de `VITE_API_URL` |
| `web/src/api/tickets.ts` | `http://localhost:4000` repetido no upload de anexo |
| `web/src/pages/TicketDetailPage.tsx` | `http://localhost:4000` repetido no download de anexo |
| `web/vite.config.ts` | Porta `5173` |
| `docker-compose.yml` | Porta `5432:5432`, volume `pgdata` e nome do projeto iguais para toda cópia |
| `api/src/services/attachment-service.ts` | Anexos em `/tmp/balcao/uploads` como padrão, compartilhado entre cópias e apagado ao reiniciar |
| `api/src/http/middlewares/auth.ts` | `JWT_SECRET` com padrão `dev-secret` |
| `blackbox/tests/helpers.ts` | `http://localhost:4000` como padrão de `API_URL` |

Além disso, a leitura do ambiente está espalhada: `process.env` é lido direto em `main.ts`, `triage-worker.ts`, `ai-client.ts`, `routes/tickets.ts`, `auth.ts` e `attachment-service.ts`, e não só em `api/src/config/env.ts`.
