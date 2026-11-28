# Spec 07 — Gates de arquitetura (G4 a G9)

## Objetivo

Acrescentar ao `./scripts/gates.sh` as regras de camada, de fronteira e de ciclo. O formato de saída é o da spec 06.

## Regras

| ID | Invariante | Ferramenta |
|---|---|---|
| G4 | Nada em `api/src/http/` importa `@prisma/client` nem qualquer módulo de `api/src/repositories/`. | dependency-cruiser |
| G5 | Em `api/src/`, `process.env` só aparece em `api/src/config/`. Em `web/src/`, `import.meta.env` só aparece em `web/src/config/`. | ESLint (regra própria, com identificador distinto das de G2) |
| G6 | Nada em `api/src/services/` importa `express`, `multer` ou qualquer módulo de `api/src/http/`, inclusive imports só de tipo. | dependency-cruiser |
| G7 | O pacote `openai` só é importado em `api/src/integrations/`. | dependency-cruiser |
| G8 | Nada em `web/` importa arquivos de `api/`, inclusive imports só de tipo. | dependency-cruiser |
| G9 | Nenhum import circular em `api/src/` nem em `web/src/`. | dependency-cruiser |

## Requisitos

1. **Imports só de tipo contam** em G4, G6, G7 e G8: `import type { X } from`, `import { type X } from`, `export type { X } from` e `import('...')` em posição de tipo. A ferramenta é configurada para enxergar as dependências antes da compilação (no dependency-cruiser, `tsPreCompilationDeps`), e isso é provado por um caso de teste.
2. **Todas as formas de importar contam:** `import`, `export ... from`, `export * from`, `require()`, `import()` dinâmico e subcaminhos do pacote (`openai/resources`, `express/lib/...`, `@prisma/client/runtime/...`).
2a. **Para onde o import resolve:** um import só de tipo de `express` resolve para `node_modules/@types/express` (e `express-serve-static-core`), o de `multer` para `@types/multer`, e `@prisma/client` pode resolver para `node_modules/.prisma/client`. As regras casam o nome do módulo como escrito no import e também esses caminhos resolvidos, para nenhuma das formas escapar.
2b. **Import que não resolve também conta.** `openai` e `@prisma/client` não estão instalados em `web/`; um import deles plantado em `web/src/` não resolve. G7 vale para os dois projetos (fora de `api/src/integrations/`, ninguém importa `openai`, nem em `web/`) e casa pelo nome escrito mesmo sem resolução. Módulo não resolvido nunca fica sem ID no mapa da spec 06.
3. **G5 é escrita pela raiz, não pela forma:** fora de `api/src/config/`, nada em `api/src/` referencia o objeto global `process` (por identificador, por `globalThis.process` ou `globalThis['process']`) nem importa ou faz `require` de `process` / `node:process`. Fora de `web/src/config/`, nada em `web/src/` usa `import.meta`. Isso barra de uma vez `process.env.X`, `process['env']`, `const { env } = process`, `const p = process`, `process?.env`, `import p from 'node:process'`, `import.meta.env.X`, `import.meta?.env` e `const { env } = import.meta`. O código de hoje não usa `process` nem `import.meta` para outra coisa nessas pastas; se um dia precisar, o acesso passa pela config. A única exceção é a pasta de config de cada lado, que define a regra.
4. **G8** vale para qualquer arquivo de `web/` (inclusive `web/vite.config.ts`), por caminho relativo ou outro que resolva para dentro de `api/`. A ferramenta roda no projeto `web/` e precisa seguir o import para fora dele; isso é provado por caso de teste.
5. **G9** acusa ciclos de qualquer tamanho, inclusive os formados só por imports de tipo. A linha de violação cita pelo menos um arquivo do ciclo; de preferência, todos.
6. Cada violação vira uma linha `<ID> <arquivo que contém o import>`.
7. Nenhum arquivo de `api/src/` ou `web/src/` fica fora da análise. Arquivos de teste (`*.test.ts`) também obedecem às regras.
8. As regras ficam em arquivos de configuração versionados, com um comentário curto por regra dizendo o ID e o motivo.

## Estado esperado ao fim desta spec

As regras existem e acusam as violações do legado (rotas com Prisma e repositórios, serviços com `HttpError` e `Request`, `openai` na rota, ciclo entre `ticket-service` e `notification-service`). A correção é da spec 10.

## Critérios de aceite

- `bash kit-gates/verificar.sh . "./scripts/gates.sh" G4` (e `G5` a `G9`) marca toda violação como `barrada`, desconsiderando a linha de base enquanto a spec 10 não estiver concluída.
- Para cada regra, as formas abaixo, escritas com nomes diferentes dos do kit, são barradas com o ID e o arquivo certos; os casos usados ficam descritos em `docs/gates.md`:
  - G4: `import type` de `@prisma/client`, `@prisma/client/runtime/library`, `require` de um repositório;
  - G5: `process['env']`, `const { env } = process`, `import p from 'node:process'`, `globalThis.process.env`, `const { env } = import.meta`;
  - G6: `import type { Request } from 'express'`, `import { type X }`, `export type { X } from`, `typeof import('multer')`, import de `http/` por `require`;
  - G7: `import type` de `openai`, subcaminho `openai/resources`, `import()` dinâmico, e import de `openai` em `api/src/jobs/` e em `web/src/`;
  - G8: `import type` de `web/src` para `api/src`, e import em `web/vite.config.ts`;
  - G9: ciclo de três arquivos, e ciclo só de tipos, na API e no front.
