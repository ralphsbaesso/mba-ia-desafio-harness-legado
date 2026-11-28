# Spec 05 — Comando de derrubada

## Objetivo

`./scripts/down.sh` encerra tudo que a subida daquela cópia iniciou, e só isso.

## Requisitos

0. Pega a trava da cópia antes de parar qualquer coisa (spec 03, requisito 2b) e a solta ao final. Se a trava é de outra execução viva (uma subida em andamento), falha com mensagem clara e código diferente de zero: é a única exceção à idempotência do requisito 6. Sem `.balcao/`, não há processo registrado: a derrubada só remove o container e não deixa pasta de estado nova para trás.
1. Encerra API, worker e front da cópia, incluindo processos filhos, mandando o sinal para o grupo de processos gravado em `.balcao/` (spec 03, requisito 6). Tenta encerramento limpo (`SIGTERM`) e só força (`SIGKILL`) o que não sair no prazo.
2. Antes de matar, confere que o PID gravado ainda é o processo que a subida iniciou: o horário de início atual (`ps -o lstart= -p <pid>`) tem de ser o gravado, com tolerância de 2 s (o valor pode oscilar 1 s após ajuste de relógio). Se o PID existe com outro horário, o número foi reutilizado por um processo alheio: a derrubada não o toca e só limpa o registro. Se o PID não existe mais mas o grupo ainda tem processo vivo, o grupo é encerrado.
3. Para e remove o container Postgres da cópia (`docker compose -p <identidade> down`). A identidade é recalculada a partir do caminho, e o compose não depende de variável: funciona mesmo que `.balcao/` tenha sido apagada.
4. **Preserva os dados por padrão:** o volume do banco, os anexos e as portas gravadas ficam, para que a próxima subida continue de onde parou.
5. Com `--purge`, remove também o volume do banco (`down -v`) e, só depois, a pasta `.balcao/` (anexos, logs e estado).
6. É idempotente: rodar sem nada no ar, ou duas vezes seguidas, termina com código 0.
7. Nunca usa busca global por nome de processo ou por porta (`pkill node`, "mate quem está na 4000"): só alcança o que está registrado no estado da cópia.
8. Ao final, informa o que foi encerrado e o que foi preservado.

## Critérios de aceite

- Com duas cópias no ar, derrubar a `copia-b` deixa a `copia-a` respondendo em `<API da copia-a>/api/health`, com worker e front funcionando.
- Depois da derrubada, nenhum processo da cópia fica vivo, as portas dela ficam livres e o container dela não existe mais.
- Subir de novo depois de derrubar funciona, e os chamados criados antes continuam lá.
- `./scripts/down.sh --purge` seguido de `./scripts/up.sh` volta ao estado de banco recém-semeado.
- `./scripts/down.sh` duas vezes seguidas, `--purge` seguido de `down.sh`, e `rm -rf .balcao` seguido de `down.sh` terminam com código 0 e sem container nem volume sobrando (no último caso, o container é removido).
- Com o registro apontando para o PID de um processo alheio (número reutilizado), a derrubada não mata esse processo e sai com 0.
- Matando só o líder de um grupo com `SIGKILL`, a derrubada ainda encerra os filhos e libera as portas.
