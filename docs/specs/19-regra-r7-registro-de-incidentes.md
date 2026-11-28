# Spec 19 — Regra própria R7: registro de incidentes conferido

## Objetivo

Conferir automaticamente o que hoje é conferido à mão em `docs/incidentes.md`.

## Requisitos

1. Um verificador Node em `scripts/gates/` (no molde do da R4) lê `docs/incidentes.md` e exige:
   - toda entrada `### I-NN` (fora do modelo de entrada do próprio documento) tem a linha `**Commit:** \`<hash>\` · \`<arquivo-chave>\``;
   - toda entrada tem linha na tabela-resumo com o mesmo hash e o mesmo arquivo, e toda linha da tabela tem entrada;
   - o hash tem ao menos 7 caracteres hexadecimais e resolve para um único commit (`git rev-parse --verify --quiet <hash>^{commit}`; ambíguo é violação);
   - o commit é ancestral de `HEAD`;
   - o commit altera o arquivo-chave pelo nome citado (`git diff-tree --no-renames -r -m --name-only`).
2. O Git é chamado com `-C <raiz>` e sem as variáveis `GIT_*` herdadas (`ambienteSemGit`, como a R4 e a guarda de cobertura; incidente da guarda muda).
3. **Histórico incompleto.** Se `git rev-parse --is-shallow-repository` responde `true`, a conferência de hashes não é possível: o verificador imprime um aviso visível ("clone raso: registro de incidentes não conferido; `git fetch --unshallow` para conferir") e não gera violação; as conferências de formato (primeiros dois itens do requisito 1) continuam valendo. A decisão (avisar em vez de reprovar um clone raso por uma regra de documento) fica registrada em `docs/pontos-em-aberto.md` para o dono.
4. Violação sai como `R7 docs/incidentes.md`, com o detalhe (ID da entrada e motivo) na saída da ferramenta.
5. Roda nos gates completos; não entra no `--rapido`.
6. Limite declarado em `docs/gates.md#r7`: a regra confere que o commit toca o arquivo, não que a mudança seja a descrita.
7. Exemplo de violação em `gates/violacoes/R7-*/` e `./scripts/violacao.sh R7 aplicar|desfazer`; testes com repositórios Git temporários: entrada sem linha de commit, linha de tabela sem entrada, hash inexistente, hash não ancestral, arquivo não alterado pelo commit, clone raso, `GIT_DIR` herdado apontando para outro repositório, worktree.
8. `docs/gates.md` (seção `r7`), `README.md` e o parágrafo de abertura de `docs/incidentes.md` são atualizados. O item "Nada confere automaticamente o registro de incidentes" de "Gates" sai de `docs/pontos-em-aberto.md`.

## Critérios de aceite

- `./scripts/gates.sh` passa com o registro atual; com o exemplo aplicado, lista `R7 docs/incidentes.md`.
- O kit de gates continua com código 0.
