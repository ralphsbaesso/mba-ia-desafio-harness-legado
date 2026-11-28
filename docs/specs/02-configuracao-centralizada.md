# Spec 02 — Configuração centralizada

## Objetivo

Tirar do código todo endereço fixo e toda leitura espalhada de ambiente, para que uma cópia possa receber as suas portas, o seu banco e a sua pasta de anexos de fora. É a base da spec 03 e corrige a invariante G5.

## Situação atual

`process.env` é lido em `main.ts`, `jobs/triage-worker.ts`, `http/middlewares/auth.ts`, `http/routes/tickets.ts`, `services/attachment-service.ts` e `integrations/ai-client.ts`. `import.meta.env` é lido em `web/src/api/client.ts`, `web/src/api/tickets.ts` e `web/src/pages/TicketDetailPage.tsx`. Endereços fixos: origem do CORS `http://localhost:5173` em `http/app.ts`, porta 4000, `/tmp/balcao/uploads`, `http://localhost:4000` no front e porta 5173 com `strictPort` em `web/vite.config.ts`.

## Requisitos

### API

1. `api/src/config/` é o único lugar de `api/src/` que lê `process.env`. Ele exporta a configuração tipada e validada (zod, já usado em `config/env.ts`). **Nada é validado na importação:** a config é obtida por função (ex.: `loadConfig()`), chamada pelos pontos de entrada (`main.ts`, o worker) e pela composição. `services/` e `integrations/` não importam `config/`: recebem os valores de que precisam (pasta de anexos, modo de IA, chave, segredo) por parâmetro ou construtor. Estado transitório aceito nesta spec: `http/routes/*` e `repositories/prisma.ts`, que hoje fazem a própria composição, ainda leem a config ao serem importados; isso sai na composição da spec 10. A leitura sem argumento é memoizada (uma por processo).
2. Variáveis: `DATABASE_URL` (obrigatória para subir API e worker), `NODE_ENV`, `PORT`, `JWT_SECRET`, `AI_MODE`, `OPENAI_API_KEY`, `UPLOAD_DIR`, `TRIAGE_INTERVAL_MS` e `WEB_ORIGIN` (nova: origem aceita pelo CORS; aceita uma lista separada por vírgula, e com um único valor o cabeçalho de CORS sai como hoje).
2a. **O que o legado aceitava continua aceito:** `AI_MODE` com qualquer valor diferente de `openai` cai em fake, sem erro; variável vazia ou só com espaços conta como ausente. `UPLOAD_DIR` é sempre resolvido para caminho absoluto, e cada item de `WEB_ORIGIN` precisa ser uma origem bem formada (sem caminho nem barra final), com `*` aceito como hoje. A função de config tem teste unitário próprio.
3. Os valores padrão de hoje continuam valendo quando a variável não vem (`PORT=4000`, `JWT_SECRET=dev-secret`, `AI_MODE=fake`, `UPLOAD_DIR=/tmp/balcao/uploads`, `TRIAGE_INTERVAL_MS=2000`, `WEB_ORIGIN=http://localhost:5173`). Esses padrões moram só em `api/src/config/`.
4. Os módulos que liam `process.env` passam a receber o valor da configuração. Nenhum literal de endereço (host, porta, caminho de `/tmp`) fica fora de `api/src/config/`.
5. Os testes unitários (`api/src/**/*.test.ts`) continuam rodando sem banco e sem `.env`. Importar um módulo de serviço ou integração num teste não pode exigir `DATABASE_URL`.
6. `api/.env.example` lista todas as variáveis, inclusive `WEB_ORIGIN`.

### Front

7. `web/src/config/` é o único lugar de `web/src/` que lê `import.meta.env`. Ele exporta a URL da API (`VITE_API_URL`, padrão `http://localhost:4000`).
8. `client.ts`, `tickets.ts` e `TicketDetailPage.tsx` usam esse valor; a URL deixa de ser repetida.
9. `web/vite.config.ts` lê a porta do servidor de desenvolvimento do ambiente (`WEB_PORT`, padrão 5173) e mantém `strictPort`: se a porta estiver ocupada, o Vite falha em vez de trocar em silêncio. O host do servidor também vem do ambiente (`WEB_HOST`), para a subida fixá-lo em `127.0.0.1`.
10. Os scripts npm de `api/package.json` deixam de exigir `api/.env`: o ambiente pode vir exportado pelo processo que os chama. A solução não pode depender de recurso do Node acima do piso (>= 22.0): a flag `--env-file-if-exists` só existe em versões posteriores, então o `.env` opcional de uso manual é carregado de outro jeito (ex.: `process.loadEnvFile` dentro de `api/src/config/`, ignorando arquivo ausente e sem sobrescrever variável já exportada). A subida (spec 04) não usa os scripts npm para lançar processos.

## Fora de escopo

Escolher as portas de cada cópia (spec 03) e os gates que vigiam esta regra (specs 07 e 09).

## Critérios de aceite

- `grep -rn "process\.env" api/src` só encontra arquivos em `api/src/config/`.
- `grep -rn "import\.meta\.env" web/src` só encontra arquivos em `web/src/config/`.
- Com `PORT`, `WEB_ORIGIN`, `UPLOAD_DIR` e `VITE_API_URL`/`WEB_PORT` diferentes dos padrões, API, worker e front funcionam nesses endereços e o login pelo front passa (CORS aceita a nova origem).
- Sem nenhuma variável além de `DATABASE_URL`, o comportamento é o de hoje.
- `npm test` em `api/` passa e a caixa-preta mantém a linha de base.
