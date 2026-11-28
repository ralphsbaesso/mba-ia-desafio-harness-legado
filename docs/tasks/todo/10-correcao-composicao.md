# Tarefa 10 — Correção do legado, etapa 2: composição (G4 e PrismaClient único)

Spec: [`10-correcao-do-legado.md`](../../specs/10-correcao-do-legado.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Tirar Prisma e repositórios de `api/src/http/` e o cliente próprio do worker.

## O que fazer

1. Ponto de composição fora de `http/`; app e rotas como fábricas que recebem serviços; `main.ts` monta o app.
2. `health` e `stats` via repositório e serviço; `/auth/me` via serviço; autenticação sem ler segredo na importação.
3. Worker usando repositório ou serviço de triagem, mesmo intervalo, lote e transições.

## Verificação

- `./scripts/gates.sh`: nenhuma linha `G4`; `grep -rn "new PrismaClient" api/src` só em `api/src/repositories/`.
- `npm test` passa; caixa-preta mantém a linha de base contra a cópia no ar; chamado novo é triado em até 15 s.
