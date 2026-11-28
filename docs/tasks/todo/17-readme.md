# Tarefa 17 — README para humanos

Spec: [`14-readme.md`](../../specs/14-readme.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Reescrever o `README.md` com as seções do entregável e a seção final sobre o desafio.

## O que fazer

1. Seções na ordem da spec 14, com exemplo real da saída da subida.
2. Última seção: descrição breve do desafio de curso e link para `docs/INDEX.md`.

## Notas herdadas

- O `README.md` legado e o `api/.env.example` ainda descrevem o passo a passo antigo (`localhost:5432`,
  três terminais, `kill -9` em porta ocupada). O README é reescrito aqui; o `api/.env.example` passa a
  dizer que só serve para uso manual fora da subida (ou sai, se a decisão sobre o `api/.env` em
  `docs/pontos-em-aberto.md` for removê-lo).
- A spec 11 (item 5a) pede no README o aviso de que `core.hooksPath` substitui `.git/hooks` em todas as
  worktrees e se desfaz com `git config --unset core.hooksPath` (hoje o aviso está em `docs/gates.md`,
  seção "Hook de pre-commit").

## Verificação

- Todas as seções presentes; cada comando do README executado como escrito.
- Nada do README legado que deixou de valer permanece.
