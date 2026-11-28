# Tarefa 13 — Regras próprias R1 a R4

Spec: [`09-regras-proprias.md`](../../specs/09-regras-proprias.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Acrescentar as quatro regras próprias aos gates, com exemplos de violação versionados e documentação.

## O que fazer

1. R1 e R2 como regras de lint com identificador próprio; R3 por busca independente do lint; R4 por verificador Node determinístico.
2. `AGENTS.md` inicial na raiz (curto e verdadeiro).
3. `gates/violacoes/` com um exemplo por regra e `scripts/violacao.sh <ID> aplicar|desfazer`.
4. `docs/gates.md` com G1 a G10 e R1 a R4; entrada no `docs/INDEX.md`.

## Verificação

- Para cada regra: `./scripts/violacao.sh <ID> aplicar && ./scripts/gates.sh` falha com a linha `<ID> <arquivo>`; `desfazer` deixa `git status` limpo.
- Uma variação de cada exemplo também é barrada.
- `./scripts/gates.sh` com código 0 antes da subida, com a cópia no ar e depois de `down --purge`.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh"` com código 0.
