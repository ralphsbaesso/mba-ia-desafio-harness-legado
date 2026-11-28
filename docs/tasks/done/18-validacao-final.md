# Tarefa 18 — Validação final pelo fluxo do avaliador

Spec: [`15-validacao-final.md`](../../specs/15-validacao-final.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Executar os onze passos do fluxo do avaliador em clone novo e registrar o resultado.

## O que fazer

1. Clone novo em pasta temporária; executar os passos da spec 15 na ordem.
2. Registrar cada passo em `docs/validacao-final.md`; pendências em `docs/pontos-em-aberto.md`; atualizar `docs/INDEX.md`.
3. Falha em qualquer passo: corrigir na origem e repetir a partir dele.
4. Limpar tudo ao final.

## Verificação

- `docs/validacao-final.md` com os onze passos passando.
- `docker ps` sem container da validação; pastas temporárias removidas; `git status` limpo.
