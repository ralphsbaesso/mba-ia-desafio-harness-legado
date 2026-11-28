# Tarefa 16 — Registro de incidentes

Spec: [`13-registro-de-incidentes.md`](../../specs/13-registro-de-incidentes.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Consolidar em `docs/incidentes.md` os erros reais dos agentes e as mudanças no harness que os impedem.

## O que fazer

1. Reunir os erros relatados ao fim de cada tarefa e os achados de QA.
2. Para cada um: o que aconteceu, a mudança no harness e o hash do commit dela (já existente no histórico).
3. Apontar o registro no `AGENTS.md` e no `docs/INDEX.md`.

## Verificação

- Três ou mais entradas; `git show --stat <hash>` de cada uma mostra commit que mexe no harness.
- `./scripts/gates.sh` com código 0.
