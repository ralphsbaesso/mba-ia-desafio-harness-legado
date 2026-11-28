# AGENTS.md

Porta de entrada para agentes no Balcão, a central de chamados: API (Express + Prisma) em `api/`,
worker de triagem em `api/src/jobs/` e front (React + Vite) em `web/`. Versão inicial e curta;
o detalhe fica em `docs/`.

## Ambiente

- Subir a cópia inteira (banco, API, worker e front): `./scripts/up.sh`. No fim ele informa os
  endereços, o banco e a pasta de anexos desta cópia. Pode ser repetido sem derrubar antes.
- Derrubar: `./scripts/down.sh` (preserva banco e anexos); `./scripts/down.sh --purge` apaga tudo.
- Cada cópia (clone ou worktree) tem portas, banco e anexos próprios: use os endereços que a
  subida informou, nunca uma porta fixa.

## Gates

- `./scripts/gates.sh` roda todas as verificações e termina com uma linha `<ID> <arquivo>` por
  violação; sai com 0 só quando não há nenhuma. Não precisa do ambiente no ar.
- `./scripts/gates.sh --rapido` roda só tipos e lint.
- O hook `.githooks/pre-commit` roda o modo rápido e bloqueia o commit com violação, inclusive em
  arquivo fora do stage. Só fica ativo depois da primeira subida; antes dela, rode
  `./scripts/gates.sh --rapido` à mão. Corrija; não use `git commit --no-verify`.
- O que cada regra (G1 a G10, R1 a R5) exige e como corrigir: [docs/gates.md](docs/gates.md).
- Corrija a violação; não a esconda. Comentário de supressão e arquivo fora da verificação
  também são barrados.

## Onde está o detalhe

- [docs/INDEX.md](docs/INDEX.md): índice da documentação e das specs.
- [docs/pontos-em-aberto.md](docs/pontos-em-aberto.md): pendências e suspeitas em aberto.
