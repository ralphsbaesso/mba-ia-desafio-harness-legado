# Tarefa 15 — Documentação para agentes

Spec: [`12-documentacao-para-agentes.md`](../../specs/12-documentacao-para-agentes.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

`AGENTS.md` definitivo, `CLAUDE.md` apontando para ele e o detalhe em `docs/`.

## O que fazer

1. `AGENTS.md` com no máximo 60 linhas e o conteúdo da spec.
2. `CLAUDE.md` reduzido a apontar para o `AGENTS.md`.
3. `docs/ambiente.md`, `docs/arquitetura.md`, revisão de `docs/gates.md`, `docs/INDEX.md` atualizado.
4. Cada afirmação aproveitada do `CLAUDE.md` legado é conferida contra o repositório.

## Verificação

- `wc -l AGENTS.md` no máximo 60; `./scripts/gates.sh` com código 0 (R4).
- Cada comando do `AGENTS.md` executado como está escrito; cada caminho existe.
- Nenhum documento cita porta fixa, comando ou caminho inexistente.
