# Tarefa 08 — Gate de código morto G10

Spec: [`08-gates-codigo-morto.md`](../../specs/08-gates-codigo-morto.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Acrescentar o knip ao comando de gates.

## O que fazer

1. Instalar knip em `api/` e `web/`, com script npm `knip` e configuração por projeto (entradas da spec).
2. Coletor do knip (arquivo, export, tipo, dependência sem uso e não declarada), com a linha de dependência no formato `G10 <projeto>/package.json <nome>`.

## Verificação

- `bash kit-gates/verificar.sh . "./scripts/gates.sh" G10`: três violações `barrada`.
- No front: tipo exportado sem uso, arquivo solto e dependência sobrando em `web/package.json` são barrados.
- As ferramentas de gate não aparecem como dependência sem uso.
