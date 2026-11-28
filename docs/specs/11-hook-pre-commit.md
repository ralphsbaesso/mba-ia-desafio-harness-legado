# Spec 11 — Hook de pre-commit

## Objetivo

Todo commit passa pelos gates de tipo e de lint antes de ser aceito, e isso fica ativo num clone novo sem passo extra.

## Requisitos

1. O hook é um arquivo versionado, `.githooks/pre-commit`, executável, em bash. Sem dependência nova (sem husky).
2. Ele roda `./scripts/gates.sh --rapido` (tipos e lint em `api/` e `web/`: G1, G2 e as regras que o mesmo lint acusa, G5, R1 e R2) e bloqueia o commit quando o comando sai com código diferente de zero. O próprio `.githooks/pre-commit` diz, em comentário e na mensagem que imprime, o que roda: G1, tipos (`tsc`), e G2, lint (ESLint), em `api/` e `web/`. Quem abre o arquivo para conferir a configuração do hook vê tipo e lint sem precisar seguir para outro script.
3. A ativação é `git config core.hooksPath .githooks`, feita pelo `./scripts/up.sh` (spec 04) a cada subida. Como a configuração é do repositório, ela vale para todas as worktrees, e o caminho relativo resolve para o `.githooks/` da worktree em que o commit acontece.
4. O hook verifica o projeto inteiro (não só os arquivos em stage): um erro de tipo num arquivo novo, mesmo isolado, bloqueia.
5. Quando bloqueia, a saída traz o detalhe de cada violação (linha e mensagem da ferramenta), termina com a lista da spec 06 e uma linha dizendo como rodar os gates completos.
5a. `core.hooksPath` é configuração do repositório inteiro: substitui `.git/hooks` em todas as worktrees. O README avisa disso e de como desfazer (`git config --unset core.hooksPath`).
6. Se `node_modules` não existir, o hook instrui a rodar `./scripts/up.sh` (ou instala, como o `gates.sh` já faz) em vez de falhar com erro obscuro.
7. O hook não sobe ambiente e não depende de banco.

## Critérios de aceite

Num clone novo, depois de `./scripts/up.sh`:

- `printf "export const total: number = 'muitos'\n" > api/src/services/teste-hook.ts && git add api/src/services/teste-hook.ts && git commit -m "teste do hook"` é bloqueado, com `G1 api/src/services/teste-hook.ts` na saída.
- Depois de desfazer, `printf "export function f(): number {\n  const sobra = 1\n  return 2\n}\n" > api/src/services/teste-hook.ts`, seguido de `git add` e `git commit`, é bloqueado, com `G2 api/src/services/teste-hook.ts`.
- Um commit sem violação é aceito.
- Numa segunda worktree, depois da subida dela, o hook também bloqueia.
