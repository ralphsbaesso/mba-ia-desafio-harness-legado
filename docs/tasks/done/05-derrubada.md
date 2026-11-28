# Tarefa 05 — Comando de derrubada

Spec: [`05-derrubada.md`](../../specs/05-derrubada.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

`./scripts/down.sh` encerra só o que a subida da cópia iniciou; `--purge` apaga também os dados.

## O que fazer

1. `scripts/down.sh` conforme a spec: grupo de processos com conferência de horário, `compose down` pela identidade recalculada, preservação por padrão, `--purge`, idempotência, resumo.

## Verificação

- Duas cópias no ar: derrubar a segunda mantém a primeira respondendo em `/api/health`, com triagem funcionando.
- Depois da derrubada: nenhum processo da cópia, portas livres, container removido; subir de novo preserva os chamados.
- `down` duas vezes, `--purge` seguido de `down`, e `rm -rf .balcao` seguido de `down`: código 0, sem container nem volume sobrando.
- Registro com PID alheio: o processo alheio sobrevive.
- Dez ciclos `up` + `down --purge` sem falha. `git status --porcelain` vazio ao final.
