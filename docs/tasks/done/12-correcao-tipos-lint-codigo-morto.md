# Tarefa 12 — Correção do legado, etapa 4: tipos, lint e código morto (G1, G2, G10)

Spec: [`10-correcao-do-legado.md`](../../specs/10-correcao-do-legado.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Zerar as violações restantes na API e no front e fechar os gates G1 a G10.

## O que fazer

1. Trocar `any` por tipos reais; remover variáveis e imports sem uso; nada de supressão.
2. Remover arquivos, exports e dependências sem uso (lockfiles atualizados).
3. Conferir que não sobrou endereço fixo fora da config nem leitura de ambiente fora dela.

## Verificação

- `./scripts/gates.sh` com código 0.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh"` com código 0 (linha de base passa, tudo `barrada`).
- `git grep -n -E "eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck" -- api/src web/src` vazio.
- Caixa-preta mantém a linha de base; front sobe e serve a aplicação; pastas e entradas fixas no lugar.
