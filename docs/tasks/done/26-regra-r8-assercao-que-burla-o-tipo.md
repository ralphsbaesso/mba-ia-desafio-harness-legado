# Tarefa 26 — Regra R8: sem asserção que burla o compilador

Spec: [`23-regra-r8-assercao-que-burla-o-tipo.md`](../../specs/23-regra-r8-assercao-que-burla-o-tipo.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Criar a regra R8, corrigir as ocorrências atuais, o exemplo de violação e a documentação.

## O que fazer

Cumprir os requisitos da spec, na ordem, e atualizar `docs/INDEX.md` quando houver documento novo.

## Verificação

Os critérios de aceite da spec, mais `./scripts/gates.sh` com código 0, os testes de `scripts/`
(`node --test scripts/lib/*.test.mjs scripts/gates/*.test.mjs scripts/contrato-front/*.test.mjs`) e os
unitários da API (`cd api && npm test`).
