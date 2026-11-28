# Tarefa 02 — Configuração centralizada na API e no front

Spec: [`02-configuracao-centralizada.md`](../../specs/02-configuracao-centralizada.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Concentrar a leitura de ambiente em `api/src/config/` e `web/src/config/` e tirar os endereços fixos do código, sem mudar comportamento.

## O que fazer

1. API: `loadConfig()` em `api/src/config/` com todas as variáveis e padrões da spec; `main.ts`, worker, CORS (`WEB_ORIGIN`, lista), JWT, anexos e IA passam a receber valores da config.
2. Front: `web/src/config/` exporta a URL da API; `client.ts`, `tickets.ts` e `TicketDetailPage.tsx` usam esse valor.
3. `web/vite.config.ts` lê `WEB_PORT` e `WEB_HOST`, mantendo `strictPort`.
4. Scripts de `api/package.json` deixam de exigir `.env`; `api/.env.example` ganha `WEB_ORIGIN`.
5. Nesta tarefa a estrutura de camadas ainda não muda (isso é das tarefas 09 a 12): só a origem dos valores.

## Verificação

- `grep -rn "process\.env" api/src` só em `api/src/config/`; `grep -rn "import\.meta" web/src` só em `web/src/config/`.
- `npm test` em `api/` passa sem `.env` e sem `DATABASE_URL`.
- Subindo à mão com `PORT`, `WEB_ORIGIN`, `UPLOAD_DIR`, `VITE_API_URL` e `WEB_PORT` fora do padrão: login com `Origin` do front responde com CORS correto, anexo cai no `UPLOAD_DIR` dado, e a caixa-preta mantém a linha de base. Derrubar ao final.
