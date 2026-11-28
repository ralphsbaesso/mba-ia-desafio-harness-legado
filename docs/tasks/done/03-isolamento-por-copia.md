# Tarefa 03 — Base do isolamento por cópia

Spec: [`03-isolamento-por-copia.md`](../../specs/03-isolamento-por-copia.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Entregar as peças em que a subida e a derrubada se apoiam: identidade, compose sem porta fixa, sonda de porta, arquivo de ambiente, trava e lançador de processos.

## O que fazer

1. `docker-compose.yml`: porta alocada pelo Docker em `127.0.0.1`, sem variável, com `healthcheck` por TCP.
2. Módulos Node em `scripts/lib/` (sem dependência externa): identidade da cópia; sonda de porta livre (IPv4 e IPv6); geração de `.balcao/env` com aspas; trava `.balcao/lock`; lançador `detached` que grava PID e horário de início; encerramento do grupo com conferência do horário.
3. `.gitignore` ignora `.balcao/` e caches de ferramentas.
4. Bash, quando usado, no subconjunto 3.2.

## Verificação

- Cada módulo exercitado por linha de comando: identidade estável e diferente para duas pastas de mesmo nome; sonda acusa porta ocupada em `127.0.0.1`, `0.0.0.0`, `::1` e `::`; lançar um `sleep`, conferir o registro, encerrar pelo grupo; registro com PID alheio não é morto.
- `docker compose -p <identidade> up -d --wait` e `down -v` funcionam sem nenhuma variável; duas identidades sobem dois Postgres ao mesmo tempo.
- Pasta com espaço no nome: env gerado é lido corretamente.
