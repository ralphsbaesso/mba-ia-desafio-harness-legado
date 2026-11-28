# Protocolo de execução das tarefas

Vale para toda tarefa de `todo/`.

1. Ler a tarefa, a spec que ela cita e a `01-visao-geral.md` (restrições que valem para tudo).
2. Implementar só o que a tarefa pede. Dúvida ou decisão não prevista: decidir, seguir e anotar em `docs/pontos-em-aberto.md`.
3. Verificar com os comandos da seção "Verificação" da tarefa, de verdade, e guardar a saída relevante.
4. Não fazer commit: o commit é feito depois da revisão de QA. Exceção: o `kit-gates/` exige `git status` limpo; para rodá-lo, é permitido um commit de trabalho (`wip: <tarefa>`), que será incorporado ao commit final da tarefa.
5. Ao terminar, relatar: o que foi feito, arquivos tocados, saída das verificações, o que não foi possível verificar e **os erros cometidos no caminho** (o que errou, como percebeu, o que evitaria repetir). Esses erros alimentam `docs/incidentes.md`.
6. Depois da aprovação do QA, a tarefa vai para `done/` e é feito um commit, sem coautor.

Regras fixas: comportamento da API congelado (a caixa-preta é o contrato), pastas e entradas fixas no lugar, nenhuma supressão, nenhuma regra afrouxada para passar, nenhum ambiente deixado no ar sem avisar.
