# Tarefa 11 — Correção do legado, etapa 3: integração de IA e ciclo (G7 e G9)

Spec: [`10-correcao-do-legado.md`](../../specs/10-correcao-do-legado.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Deixar `openai` só em `api/src/integrations/` e desfazer o import circular.

## O que fazer

1. `suggest-reply` passa a usar `integrations/ai-client`; texto do modo fake idêntico; um só prompt no modo `openai`.
2. Desfazer o ciclo `ticket-service` ↔ `notification-service`.

## Verificação

- `./scripts/gates.sh`: nenhuma linha `G7` nem `G9`.
- `npm test` passa; caixa-preta (inclusive `suggest`) mantém a linha de base.
