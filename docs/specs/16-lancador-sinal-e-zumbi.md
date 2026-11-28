# Spec 16 — Lançador: sinal antes do registro e processo zumbi

## Objetivo

Fechar duas janelas do lançador de processos (`scripts/lib/processo.mjs`) que estavam aceitas como limite.

## Requisitos

1. **Sinal antes do registro.** O lançador instala o tratador de SIGINT e SIGTERM antes do `spawn`; durante a janela entre o `spawn` e a gravação do registro, o tratador só marca que o sinal chegou. Gravado o registro, se houve sinal, o lançador encerra o grupo recém-criado, remove o registro e sai com código diferente de zero. Nenhum processo fica sem registro.
2. **Zumbi conta como morto.** Um processo cujo estado em `ps -o stat=` começa com `Z` é tratado como encerrado na conferência de "grupo vivo": a derrubada não falha por causa dele depois do SIGKILL.
3. Falha do próprio `ps` continua sendo erro, não "processo morto" (incidente I-01).
4. Compatível com Linux e macOS.
5. Testes em `scripts/lib/processo.test.mjs` para os dois casos. O teste do sinal é determinístico: usa um ponto de injeção (por exemplo, a função de gravação do registro recebida por parâmetro, que o teste atrasa), não espera por tempo. O do zumbi pode usar a leitura do estado isolada numa função testável com saída simulada do `ps`, além de um zumbi real quando o sistema permitir.
6. O item "Derrubada sem `.balcao/` corre com outra execução" de "Ambiente" em `docs/pontos-em-aberto.md` fica só com a parte (a), como limite aceito pelo dono.

## Critérios de aceite

- Os testes de `scripts/lib/` passam, com os casos novos.
- Subida, subida repetida e derrubada continuam funcionando; `./scripts/gates.sh` passa.
