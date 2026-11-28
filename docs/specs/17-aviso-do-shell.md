# Spec 17 — Aviso do shell no AGENTS.md

## Objetivo

Evitar a repetição do erro mais frequente do registro de incidentes: comando avulso de agente escrito para bash e executado em zsh.

## Requisitos

1. O `AGENTS.md` ganha uma linha: o shell da ferramenta pode ser zsh; glob vai entre aspas, e laço, `PIPESTATUS` ou divisão de palavras vão dentro de `bash -c '...'`. O texto é escrito de forma que a R4 não tome o exemplo por caminho ou comando inexistente.
2. O `AGENTS.md` continua com no máximo 60 linhas e passando na R4.
3. A entrega é em **dois commits**, porque um commit não cita o próprio hash:
   - commit 1: a linha no `AGENTS.md`;
   - commit 2: o item do zsh sai de "sem mudança no harness" em `docs/incidentes.md` e vira incidente fechado (entrada e linha na tabela-resumo), citando o hash do commit 1, arquivo-chave `AGENTS.md`, tipo "só aviso"; e o item 7 de "Ambiente" sai de `docs/pontos-em-aberto.md`.
4. O mesmo vale para qualquer incidente novo das specs 16 a 22: a entrada entra num commit posterior ao da mudança que ela cita, e passa na R7 (spec 19).

## Critérios de aceite

- `wc -l AGENTS.md` dá no máximo 60 e `./scripts/gates.sh` passa (R4 e R7 inclusive).
