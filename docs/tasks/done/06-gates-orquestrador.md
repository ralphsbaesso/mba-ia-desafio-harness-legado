# Tarefa 06 — Orquestrador de gates e G1 a G3

Spec: [`06-gates-orquestrador.md`](../../specs/06-gates-orquestrador.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Criar `./scripts/gates.sh`, os coletores e as regras G1, G2 e G3. O código legado ainda vai falhar: a correção vem depois.

## O que fazer

1. Instalar ESLint e typescript-eslint em `api/` e `web/` (lockfiles atualizados) e criar os scripts npm `typecheck` e `lint` em cada projeto.
2. `scripts/gates.sh` (orquestra, não para na primeira falha, bloco final ordenado e sem repetição, código de saída, modo `--rapido`) e coletores em `scripts/gates/` para `tsc`, ESLint e vitest.
3. Configuração do ESLint conforme a spec (variável, parâmetro e import sem uso; `any` explícito; warning conta).

## Verificação

- `./scripts/gates.sh` roda até o fim com G1, G2 e G3 falhando juntos e imprime o bloco final com caminhos a partir da raiz.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh" G1`, `G2` e `G3`: todas as violações `barrada`.
- Violações escritas à mão com outros nomes (erro de tipo no front, `as any`, `any` em genérico, parâmetro sem uso, import sem uso, teste que não carrega) são barradas com o ID certo; `git status` limpo depois.
