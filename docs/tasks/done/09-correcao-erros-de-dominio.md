# Tarefa 09 — Correção do legado, etapa 1: erros de domínio (G6)

Spec: [`10-correcao-do-legado.md`](../../specs/10-correcao-do-legado.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Tirar `http/`, `express` e `multer` de `api/src/services/`.

## O que fazer

1. Erro de domínio fora de `http/` (código e mensagem); serviços passam a lançá-lo; `http/` traduz para status e corpo com mapa tipado.
2. `AttachmentService.upload(user, ticketId, file?)` sem `Request`, preservando a ordem das validações.
3. Erros do `auth-service` no mesmo estilo. Testes unitários adaptados.

## Verificação

- `./scripts/gates.sh`: nenhuma linha `G6`.
- `npm test` em `api/` passa.
- Com a cópia no ar (`./scripts/up.sh`), a caixa-preta mantém a linha de base.
