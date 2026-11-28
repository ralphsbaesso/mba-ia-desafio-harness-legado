# Tarefa 01 — Linha de base do legado

Spec: [`01-visao-geral.md`](../../specs/01-visao-geral.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Subir o Balcão uma vez pelo README legado, rodar a caixa-preta e registrar o resultado, antes de qualquer mudança no código.

## O que fazer

1. Seguir o `README.md` atual (Postgres, `api/.env`, migrations, seed, API, worker, front), instalando com `npm ci`.
2. Rodar `blackbox/` (`npm ci && npm test`) contra `http://localhost:4000` e rodar `npm test` em `api/`.
3. Registrar em `docs/linha-de-base.md`: data, comandos, total de testes, quais passam e quais falham, e o que travou no caminho (as dores do legado).
4. Derrubar tudo: processos encerrados, `docker compose down -v`, `api/.env` removido.
5. Versionar `.tool-versions` (Node 22) e acrescentar `docs/linha-de-base.md` ao `docs/INDEX.md`.

## Verificação

- `docs/linha-de-base.md` existe com o resultado da caixa-preta.
- `docker ps` sem container do Balcão; portas 4000, 5173 e 5432 livres.
- Nenhum arquivo de `api/` ou `web/` alterado (`git status`).
