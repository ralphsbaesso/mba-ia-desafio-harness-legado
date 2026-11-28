# Spec 08 — Gate de código morto (G10)

## Objetivo

Acrescentar ao `./scripts/gates.sh` a regra G10: nenhum arquivo sem uso, export sem uso (inclusive de tipo) ou dependência declarada sem uso em `api/` e em `web/`.

## Ferramenta

knip, com uma configuração por projeto (`api/` e `web/`), lido pela saída JSON.

## Requisitos

1. **Pontos de entrada** declarados: na API, `src/main.ts`, `src/jobs/triage-worker.ts`, `prisma/seed.ts`, os testes (`src/**/*.test.ts`, `test/integration/**/*.test.ts`) e as configs do vitest; no front, `index.html` → `src/main.tsx` e `vite.config.ts`.
2. **Arquivo sem uso:** linha `G10 <arquivo>`.
3. **Export sem uso**, de valor ou de tipo (`export type`, `export interface`, enum, membro reexportado): linha `G10 <arquivo>`. A configuração não liga opção que esconda export (`ignoreExportsUsedInFile` fica desligado). O caso do kit `G10-c` (export sem uso num módulo que tem teste ao lado) é barrado; a opção do knip que garante isso é escolha da implementação, registrada em `docs/gates.md`.
4. **Dependência sem uso** (`dependencies` e `devDependencies`): linha `G10 <projeto>/package.json <nome-da-dependência>`. A detecção não depende de a dependência estar instalada: o kit a acrescenta ao `package.json` sem rodar instalação.
5. Dependência usada mas não declarada e binário não declarado também são reportados como G10.
6. Nada de `api/src/` ou `web/src/` entra em `ignore`. As ferramentas de gate são enxergadas pelo knip por estarem em scripts npm do projeto (spec 01); não entram em `ignoreDependencies`. Exceções de dependência só para pacote que a ferramenta comprovadamente não consegue enxergar, cada uma com o motivo ao lado.
7. O gate não depende de ambiente no ar nem de `.env`.

## Estado esperado ao fim desta spec

A regra existe e acusa o código morto do legado (ex.: `api/src/utils/legacy-sla.ts`, exports e dependências sem uso). A correção é da spec 10.

## Critérios de aceite

- `bash kit-gates/verificar.sh . "./scripts/gates.sh" G10` marca as três violações (arquivo, dependência, export) como `barrada`, desconsiderando a linha de base enquanto a spec 10 não estiver concluída.
- Um tipo exportado e não usado no front, um arquivo solto em `web/src/` e uma dependência sobrando em `web/package.json` são barrados com `G10` e o arquivo (ou o nome da dependência) na linha.
