# Spec 06 — Orquestrador de gates e gates básicos (G1, G2, G3)

## Objetivo

Um único comando, `./scripts/gates.sh`, roda todas as verificações e termina com a lista das violações. Esta spec define o orquestrador, o formato de saída e as três primeiras regras. As specs 07, 08 e 09 acrescentam regras ao mesmo comando.

## Requisitos do orquestrador

1. Roda de qualquer diretório da cópia, sem depender de ambiente no ar (não precisa de banco, API nem `.env`). Instala com `npm ci` **só quando `node_modules` não existe** em `api/` ou `web/`; nunca compara com o `package.json` nem com o lock (o kit acrescenta uma dependência ao `package.json` sem tocar no lock, e os gates precisam rodar assim mesmo). Se o Prisma Client não estiver gerado, roda `prisma generate` (não precisa de banco), para o `tsc` não acusar o projeto inteiro.
2. Roda **todas** as verificações, mesmo quando uma falha. Uma ferramenta que quebra (erro de execução, e não violação) conta como falha do gate correspondente e aparece na lista com o ID da regra.
3. A saída termina com um bloco final de violações, **uma linha por violação**, no formato `<ID> <arquivo>`, com o caminho relativo à raiz do repositório (ex.: `G4 api/src/http/routes/stats.ts`). Para dependência sem uso: `G10 api/package.json left-pad`.
4. Linhas repetidas são eliminadas e a lista é ordenada. Depois dela vem um resumo (total de violações, ou "gates ok").
5. Código de saída 0 só quando não há violação; diferente de zero caso contrário.
6. O detalhe de cada violação (linha, regra da ferramenta, mensagem) é impresso no stdout antes do bloco final, para o agente entender o que corrigir sem abrir outro arquivo. A saída bruta completa de cada ferramenta fica em `.balcao/gates/` (ignorada pelo Git), e o caminho é informado no fim, junto com o apontamento para `docs/gates.md`.
7. Aceita um modo rápido, `./scripts/gates.sh --rapido`, que roda só as verificações de tipos e de lint (usado pelo hook, spec 11): G1, G2 e o que o mesmo lint também acusa (G5, R1 e R2, quando existirem). O rápido é definido por verificação, não por ID.
8. As verificações se restringem às pastas do projeto (`api/`, `web/` e arquivos da raiz que a regra citar). `kit-gates/`, `blackbox/` e `node_modules` não são analisados.
9. O shell só prepara (entra na cópia, garante dependências, gera o Prisma Client) e chama um executor em Node, que roda as verificações listadas em `scripts/gates/verificacoes.mjs`, em paralelo, e monta a saída. A conversão da saída de cada ferramenta em linhas `<ID> <arquivo>` mora em coletores Node (`scripts/gates/`), um por ferramenta, que leem a saída estruturada (JSON) quando ela existe; para o `tsc`, que não tem JSON, leem `--pretty false`. Os caminhos saem sempre relativos à raiz do repositório (`api/src/...`, `web/src/...`), mesmo que a ferramenta rode dentro do projeto.
10. Cada ID tem uma origem inconfundível: o mapa `regra da ferramenta → ID` é explícito e versionado (ex.: regra de ESLint própria para G5, outra para R1; nome da regra do dependency-cruiser contendo o ID). Uma violação de G5 nunca sai como G2.
11. Violação sem arquivo (erro global de configuração, ferramenta que não executou) vira uma linha com o ID e o arquivo de configuração da ferramenta (ex.: `G1 api/tsconfig.json`).
12a. **Sem escape por comentário nem por arquivo invisível.** Comentário de configuração do ESLint não desliga regra (`noInlineConfig`); `@ts-nocheck`, `@ts-ignore` e `@ts-expect-error` são acusados como G1; todo arquivo de código de `api/src` e `web/src` (inclusive `.d.ts`, pastas iniciadas por ponto e pastas chamadas `dist`) que o `tsc` ou o ESLint não chegue a verificar vira violação de G1 ou G2 com o próprio arquivo.
12b. Cada execução grava a saída bruta num diretório próprio dentro de `.balcao/gates/`: duas execuções simultâneas na mesma cópia não interferem uma na outra.
12. Nenhuma ferramenta deixa arquivo novo rastreável: caches e relatórios vão para `node_modules/.cache` ou `.balcao/`, ou são ignorados no `.gitignore`.

## Regras

| ID | Invariante | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e em `web/`. | `tsc --noEmit` em cada projeto |
| G2 | Lint sem erro e sem warning em `api/` e em `web/`, acusando pelo menos variável sem uso, import sem uso e `any` explícito. | ESLint com typescript-eslint, `--max-warnings 0` |
| G3 | Os testes unitários `api/src/**/*.test.ts` rodam e passam. | vitest |

Detalhes:

- G1 cobre todos os arquivos de `api/src/` e `web/src/` (o `tsconfig` de cada projeto não exclui nada dessas pastas). Cada arquivo com erro vira uma linha `G1 <arquivo>`.
- G2 trata warning como violação. Variável sem uso, parâmetro sem uso (`args: 'all'`, inclusive erro de `catch`), import sem uso e `any` explícito (em qualquer posição: parâmetro, retorno, `as any`, genérico) são erro. A única convenção aceita é o **parâmetro** iniciado por `_`, para assinaturas impostas por framework (o tratador de erro do Express precisa dos quatro parâmetros); variável e import não têm exceção. O lint cobre também `api/prisma/` e `api/test/`. Cada arquivo com problema vira uma linha `G2 <arquivo>`.
- G3: cada arquivo de teste com falha (ou que não carrega) vira `G3 <arquivo>`. Zero testes encontrados também é falha.

## Estado esperado ao fim desta spec

O comando existe e acusa as violações do legado. O código ainda **não** passa: a correção é da spec 10. As regras são escritas primeiro, de propósito.

## Critérios de aceite

- `./scripts/gates.sh` roda até o fim e imprime o bloco final mesmo com G1, G2 e G3 falhando ao mesmo tempo.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh" G1` (e `G2`, `G3`) marca toda violação como `barrada`. Enquanto a spec 10 não estiver concluída, o kit avisa que a linha de base falhou e sai com código diferente de zero; o que se confere aqui é o resultado de cada violação. O kit exige `git status` limpo, então roda sobre um commit.
- Um erro de tipo, uma variável sem uso, um `any` e um teste falhando, escritos de formas diferentes das do kit, aparecem na lista com o ID e o arquivo certos.
