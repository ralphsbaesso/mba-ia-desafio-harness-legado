# Tarefa 04 — Comando de subida e seed idempotente

Spec: [`04-subida.md`](../../specs/04-subida.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

`./scripts/up.sh` sobe a cópia inteira a partir de um clone limpo e pode ser repetido; a seed deixa de falhar na segunda vez.

## O que fazer

1. `scripts/up.sh` com as etapas da spec, na ordem dela (pré-requisitos, identidade, trava, encerrar os processos da própria cópia, portas e ambiente, hook se `.githooks/` existir, `npm ci`, Postgres com `--wait`, `prisma generate`, `migrate deploy`, seed, processos pelo lançador, espera de saúde com prazo, resumo).
2. Retry de porta em `EADDRINUSE`, trava da cópia, limpeza do que a tentativa iniciou quando falha.
3. `api/prisma/seed.ts` com guarda transacional (spec 04, requisito 9).

## Verificação

- Clone novo em pasta temporária: `./scripts/up.sh` com código 0 e resumo (API, front, banco, anexos); `/api/health` 200; login das três contas.
- Segunda subida seguida: código 0, mesmas portas, um processo de cada; 3 usuários, 3 chamados e 3 respostas da seed, chamados triados continuam triados.
- Segunda cópia (`git worktree add`) sobe junto, com portas, banco e anexos diferentes; chamado de uma não aparece na outra; cada uma tria os seus.
- Caixa-preta passa contra as duas. Portas 4000/5173 ocupadas por outro programa: sobe em outras.
- Derrubar à mão o que foi criado (a derrubada é a tarefa 05) e remover as pastas temporárias.
