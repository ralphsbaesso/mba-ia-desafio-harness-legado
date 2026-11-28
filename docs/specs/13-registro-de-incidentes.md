# Spec 13 — Registro de incidentes

## Objetivo

Mostrar o harness aprendendo com os erros dos agentes: a cada erro real, uma mudança no harness que impede a repetição.

## Requisitos

1. O registro fica em `docs/incidentes.md`.
2. Tem **pelo menos três** entradas, todas de erros **reais** cometidos por agentes durante este trabalho. Nada inventado: se um erro não aconteceu, ele não entra.
3. Cada entrada traz:
   - **O que aconteceu:** o erro do agente, em uma ou duas frases, com o sintoma observado.
   - **Mudança no harness:** o gate, hook, script ou documento para agentes que passou a impedir a repetição.
   - **Commit:** o hash de um commit que existe no histórico da `main` e que mexe no harness (`scripts/`, configuração de gates, `.githooks/`, `AGENTS.md`, `docs/`).
4. Os incidentes são anotados quando acontecem, durante as demais tarefas: cada tarefa que termina informa os erros que o agente cometeu e como foram percebidos (gate, QA, teste manual). A entrada só é fechada depois que a mudança no harness é commitada, para que o hash exista.
5. Como o hash de um commit não pode aparecer dentro do próprio commit, a entrada do incidente é escrita num commit posterior ao da mudança que ela cita.
6. O `AGENTS.md` aponta para o registro e diz que todo erro novo de agente vira uma entrada com mudança no harness.
7. Depois que um hash entra no registro, o histórico não é reescrito (sem rebase, squash nem amend dos commits citados).
8. Se menos de três erros reais tiverem sido observados até a última tarefa, isso é anotado em `docs/pontos-em-aberto.md` e o registro fica com os que existem; nenhuma entrada é fabricada.

## Critérios de aceite

- `docs/incidentes.md` tem três ou mais entradas completas.
- Para cada entrada, `git show --stat <hash>` mostra um commit existente que altera arquivos do harness.
- A mudança citada tem relação direta com o erro descrito (o erro, se repetido, seria barrado ou evitado).
