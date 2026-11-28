# Tarefa 14 — Hook de pre-commit

Spec: [`11-hook-pre-commit.md`](../../specs/11-hook-pre-commit.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Bloquear commit com erro de tipo ou de lint, ativo depois da subida.

## O que fazer

1. `.githooks/pre-commit` executável chamando `./scripts/gates.sh --rapido` e dizendo, em comentário e na mensagem, que roda G1 (`tsc`) e G2 (ESLint).
2. `scripts/up.sh` configura `core.hooksPath`.

## Verificação

- Clone novo + `./scripts/up.sh`: os dois commits de teste da spec são bloqueados (`G1` e `G2` na saída); commit limpo é aceito.
- Na segunda worktree, depois da subida dela, o hook também bloqueia.
