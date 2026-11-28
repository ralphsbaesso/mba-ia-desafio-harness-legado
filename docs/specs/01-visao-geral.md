# Spec 01 — Visão geral e linha de base

## Objetivo

Fixar o escopo, as restrições e a linha de base do trabalho de instalação do harness do Balcão, descrito em `ENUNCIADO.md`. As demais specs partem desta.

## Escopo

Instalar o harness: ambiente que sobe sozinho por cópia, gates, hook, documentação para agentes e registro de incidentes. Não é reescrita nem feature nova.

## Restrições que valem para todas as specs

1. **Comportamento congelado.** Rotas, corpos, status e códigos de erro da API não mudam. A suíte `blackbox/` é o contrato; ela não é alterada.
2. **Pastas e entradas fixas** não são movidas nem renomeadas: `api/src/main.ts`, `api/src/config/`, `api/src/domain/`, `api/src/http/`, `api/src/services/`, `api/src/repositories/`, `api/src/integrations/`, `api/src/jobs/triage-worker.ts`, `web/src/`, `web/src/main.tsx` e o padrão `api/src/**/*.test.ts`.
3. **Stack fixa:** Express, Prisma, Postgres, React e Vite. Só ferramentas de desenvolvimento podem ser adicionadas.
4. **Contas da seed** e **IA em modo fake por padrão** não mudam. O worker continua um processo separado.
5. **Máquina alvo:** Linux ou macOS com Docker, Git e Node.js LTS (>= 22). Scripts em bash e Node; nada mais é pressuposto (sem `make`, `jq`, `lsof`, `psql` local, `setsid`, `/proc`, `sha256sum`). O bash fica no subconjunto da versão 3.2 (a do macOS): sem `mapfile` nem array associativo. O que for além disso (hash, sonda de porta, lançar e supervisionar processo, gerar arquivo de ambiente, ler JSON) é feito em Node.
6. **Sem supressão:** nenhum `eslint-disable`, `@ts-ignore`, `@ts-expect-error` ou `@ts-nocheck` em `api/src/` e `web/src/`; nenhum arquivo dessas pastas fora das verificações.
7. **Instalação respeita o lockfile:** dependências são instaladas com `npm ci`. Ao adicionar ferramenta de desenvolvimento, o lockfile é atualizado de propósito e versionado.
8. **Idioma:** documentação, mensagens de script e commits em português.
9. **Árvore limpa:** cada tarefa termina em commit, com `git status --porcelain` vazio. Tudo que subida, gates e ferramentas geram (estado, logs, caches) é ignorado pelo Git. O `kit-gates/` se recusa a rodar com pendências.
10. **Histórico não é reescrito** (sem rebase, squash ou amend) em commits já citados no registro de incidentes.

## Decisões de projeto (fechadas)

| Tema | Decisão |
|---|---|
| Node local | Node 22 LTS, fixado em `.tool-versions` |
| Comandos | `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh` |
| Isolamento do banco | um container Postgres por cópia |
| Ferramentas de gate | `tsc`, ESLint (typescript-eslint), vitest, dependency-cruiser, knip |
| Onde ficam as ferramentas | `devDependencies` de `api/` e de `web/` (não há `package.json` na raiz), cada uma exposta por um script npm do projeto (`typecheck`, `lint`, `depcruise`, `knip`), que o `gates.sh` chama. Assim o knip enxerga o uso delas. |
| Host | o front escuta em `127.0.0.1`; a API continua escutando como hoje (`listen(porta)`, todas as interfaces), porque mudar isso seria mudar comportamento; a sonda de porta enxerga os dois casos. A saúde é sondada em `127.0.0.1`, os endereços informados usam `http://localhost:<porta>` e o CORS aceita as duas formas da origem do front da cópia |
| Regras próprias | R1 endereço fixo, R2 PrismaClient, R3 supressão, R4 AGENTS.md, R5 fronteira da composição |
| Hook | `.githooks/pre-commit` via `core.hooksPath`, rodando tipo e lint |

## Linha de base

Antes de qualquer mudança no código, o Balcão é subido uma vez pelo README legado e a suíte `blackbox/` é executada contra ele.

- O resultado (testes que passam e que falham no legado) é registrado em `docs/linha-de-base.md`.
- A partir daí, "a API funciona como antes" significa: o mesmo conjunto de testes da caixa-preta passa.
- O ambiente legado é derrubado ao final (container e volume removidos), liberando as portas 4000, 5173 e 5432.

## Critérios de aceite

- `docs/linha-de-base.md` existe, com a data, os comandos usados e o resultado da caixa-preta no legado.
- Nenhum processo ou container da linha de base fica rodando.
