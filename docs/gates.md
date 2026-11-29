# Gates

`./scripts/gates.sh` roda todas as verificações da cópia e termina com uma linha `<ID> <arquivo>` por
violação. Achou `G6 api/src/services/x.ts` na saída? Clique no ID na tabela abaixo: cada seção diz o
que a regra exige, por quê, com que ferramenta, o que pega, o que fica de fora por decisão e como
reproduzir. Specs: [06](specs/06-gates-orquestrador.md), [07](specs/07-gates-arquitetura.md),
[08](specs/08-gates-codigo-morto.md), [09](specs/09-regras-proprias.md),
[18](specs/18-regra-r6-erro-em-rota.md), [19](specs/19-regra-r7-registro-de-incidentes.md) e
[23](specs/23-regra-r8-assercao-que-burla-o-tipo.md).

| ID | Invariante | Ferramenta | Configuração |
|---|---|---|---|
| [G1](#g1) | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` (+ ESLint para diretivas `@ts-*`) | `api/tsconfig.json`, `api/tsconfig.dts.json`, `web/tsconfig.json` |
| [G2](#g2) | Lint sem erro nem warning | ESLint + typescript-eslint | `api/eslint.config.mjs`, `web/eslint.config.mjs` |
| [G3](#g3) | Testes unitários da API passam | vitest | `api/vitest.config.mts` |
| [G4](#g4) | `http/` não importa Prisma nem repositórios | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| [G5](#g5) | Ambiente só lido na pasta de config | ESLint (regra própria) | `scripts/gates/plugin-eslint.mjs` |
| [G6](#g6) | Serviço não conhece HTTP | dependency-cruiser + ESLint | `api/.dependency-cruiser.cjs` |
| [G7](#g7) | `openai` só em `api/src/integrations/` | dependency-cruiser | `api/.dependency-cruiser.cjs`, `web/.dependency-cruiser.cjs` |
| [G8](#g8) | O front não importa nada de `api/` | dependency-cruiser | `web/.dependency-cruiser.cjs` |
| [G9](#g9) | Nenhum ciclo de import | dependency-cruiser | `api/.dependency-cruiser.cjs`, `web/.dependency-cruiser.cjs` |
| [G10](#g10) | Nada sem uso (arquivo, export, dependência) | knip + dependency-cruiser + ESLint | `api/knip.jsonc`, `web/knip.jsonc` |
| [R1](#r1) | Sem endereço fixo fora da config | ESLint (regra própria) | `scripts/gates/plugin-eslint.mjs` |
| [R2](#r2) | `PrismaClient` só instanciado em `repositories/` | ESLint (regra própria) | `scripts/gates/plugin-eslint.mjs` |
| [R3](#r3) | Nenhum comentário de supressão | verificador Node | `scripts/gates/supressao.mjs` |
| [R4](#r4) | Todo `AGENTS.md` curto e verdadeiro | verificador Node | `scripts/gates/agents-md.mjs` |
| [R5](#r5) | Fronteiras da composição: integração, cliente Prisma e express | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| [R6](#r6) | Rota não monta resposta de erro: erro sai por `DomainError` | ESLint (regra própria) | `scripts/gates/plugin-eslint.mjs` |
| [R7](#r7) | Registro de incidentes conferido com o histórico do Git | verificador Node | `scripts/gates/incidentes.mjs` |
| [R8](#r8) | Sem asserção que burla o compilador (`as never`, `as unknown as T`) | ESLint (regra própria) | `scripts/gates/plugin-eslint.mjs` |

O mapa regra da ferramenta → ID é explícito: `scripts/gates/regras-eslint.mjs` (ESLint) e
`scripts/gates/regras-depcruise.mjs` (dependency-cruiser, nome da regra começando pelo ID). Uma regra
fora do mapa não some: no ESLint sai como G2, no dependency-cruiser por todos os IDs da verificação,
com o aviso "fora do mapa".

## Como rodar

```bash
./scripts/gates.sh            # todas as verificações
./scripts/gates.sh --rapido   # só tipos e lint (o que o hook de pre-commit roda)
./scripts/gates.sh --help
```

Roda de qualquer diretório da cópia e não precisa de ambiente no ar (banco, API, `.env`). O shell só
prepara: instala com `npm ci` quando falta `node_modules` em `api/` ou `web/` (nunca compara com o
lock), roda `prisma generate` quando o Prisma Client não corresponde ao schema e passa a vez ao
executor Node (`scripts/gates/executar.mjs`), que roda as verificações de
`scripts/gates/verificacoes.mjs` em paralelo, todas, mesmo quando uma falha.

Código de saída: 0 sem violação; 1 com violação; 2 opção desconhecida; 3 erro interno do executor
(o resultado não vale e nenhuma lista é impressa); 4 sem Node.js 22 ou mais novo no `PATH` (o
`node` falta, é de outra versão ou é um shim do asdf sem a versão do `.tool-versions` instalada):
recusa antes de instalar ou verificar qualquer coisa e diz o que `node -v` respondeu. Sem essa
recusa, um Node antigo fazia vitest, knip e dependency-cruiser quebrarem, e cada quebra saía como
violação.

## Como ler a saída

1. A lista das verificações, cada uma com os IDs que guarda (`eslint-api (G1, G2, G5, G6, G10, R1, R2, R6, R8)`).
2. Para cada verificação com problema, um bloco `--- <verificação> (IDs): N ocorrência(s)` com uma
   linha por ocorrência: `<ID> <arquivo>  <linha>:<coluna> <regra da ferramenta> <mensagem>`. É aqui
   que está o que corrigir.
3. O bloco final, `==> violações (ID arquivo)`: uma linha por violação, `<ID> <arquivo>`, caminho a
   partir da raiz, sem repetição, em ordem de bytes. Dependência sem uso traz o nome:
   `G10 api/package.json left-pad`. Violação sem arquivo (ferramenta que não executou, config
   quebrada, prazo esgotado, coletor que não respondeu) sai no arquivo de configuração da ferramenta
   (`G1 api/tsconfig.json`).
4. Os avisos, se houver, no bloco `==> avisos (não reprovam)`: uma linha `aviso: <ID> <arquivo> <texto>`
   por aviso, também gravadas em `avisos.txt` na pasta da execução. Hoje só a [R7](#r7) avisa, em
   clone raso. Aviso não muda o código de saída.
5. O resumo (`3 violação(ões): G1: 1, G10: 2`) ou `gates ok`.

Um arquivo novo costuma aparecer em mais de uma regra: quase toda violação plantada num arquivo novo
também é um arquivo sem uso (`G10`). Corrija a regra principal e veja se o resto some.

**Saída bruta.** Cada execução grava em `.balcao/gates/<data-hora>-<pid>/` o log (`<verificação>.log`)
e o JSON (`<verificação>.json`) de cada ferramenta, mais `violacoes.txt` (o bloco final) e `avisos.txt`
(as linhas `aviso:`; vazio quando não há aviso). O link
`.balcao/gates/ultima` aponta para a última execução (sem link, `.balcao/gates/ultima.txt` traz o
caminho). Pastas com mais de 1 h são apagadas na execução seguinte; duas execuções simultâneas na
mesma cópia não se atropelam. `.balcao/` é ignorada pelo Git.

**Modo rápido.** `--rapido` roda as verificações marcadas com `rapido: true`: os `tsc` e os
ESLint. Como o lint também guarda G5, G6 (parte), G10 (tag), R1, R2, R6 e R8, esses IDs aparecem no rápido;
G3, G4, G7, G8, G9, o resto de G10, R3, R4, R5 e R7 só no completo. O rápido é definido por verificação,
não por ID.

## Hook de pre-commit

Spec [11](specs/11-hook-pre-commit.md). `.githooks/pre-commit` roda `./scripts/gates.sh --rapido` na
raiz da worktree do commit e bloqueia o commit quando ele sai com código diferente de 0: G1, tipos
(`tsc`), e G2, lint (ESLint), em `api/` e `web/`, mais o que o mesmo lint acusa (G5, G6, G10 de tag,
R1, R2, R6, R8). Leva poucos segundos com `node_modules` instalado; não sobe ambiente, não usa banco e não pega
a trava da cópia, então funciona com a cópia derrubada. Commit aceito mostra
`pre-commit: tipos e lint ok (N s) · gates completos: ./scripts/gates.sh`; bloqueado, a saída normal
dos gates (detalhe, lista `<ID> <arquivo>`, resumo) e as linhas do hook: que o commit não foi feito e
os arquivos continuam em stage, quais arquivos acusados estão fora deste commit (só na árvore de
trabalho) e como rodar o completo. Se os gates não conseguem rodar (sem lista de violações), o hook
diz isso e mostra o fim da saída; sem `node` no PATH do hook (commit por IDE), bloqueia antes, com
mensagem própria.

- **Ativação:** `./scripts/up.sh` roda `git config core.hooksPath .githooks` a cada subida e diz na
  saída que o hook ficou ativo. A configuração é do repositório (`.git/config`), não da worktree: vale
  para todas as worktrees, e o caminho relativo resolve para o `.githooks/` da worktree em que o
  commit acontece (cada uma roda os próprios gates, nos próprios arquivos). Num clone novo, antes da
  primeira subida, não há hook.
- **Identidade do Git:** sem `user.name` e `user.email`, `git commit` para em "Author identity
  unknown" antes de chamar o hook, e o bloqueio de tipos e lint não aparece. A subida confere com
  `git var GIT_AUTHOR_IDENT` e `git var GIT_COMMITTER_IDENT` (resolvem a identidade como o commit) e,
  se faltar, avisa na etapa "hook do Git" e no resumo final, sem falhar; configure com
  `git config user.name "<nome>"` e `git config user.email "<email>"`.
- **Bit de execução:** sem ele o Git ignora o hook em silêncio (zip, `core.fileMode=false`,
  `chmod -x`); a subida repõe com `chmod +x` e avisa, e falha se não conseguir.
- **`core.hooksPath` substitui `.git/hooks`:** enquanto estiver configurado, os hooks que você tinha
  em `.git/hooks/` não rodam (nenhum deles, não só o pre-commit). A subida avisa quando troca um valor
  anterior e quando há hook próprio executável em `.git/hooks/` (fora os `.sample`). Um
  `core.hooksPath` global ou do sistema (Husky, ferramenta corporativa) não é alterado: o valor do
  repositório vence só nesta cópia, os hooks de lá não rodam aqui, e a subida diz isso. Para desfazer: `git config --unset core.hooksPath` (a próxima subida ativa de novo).
- **Projeto inteiro, como está no disco:** o hook verifica a árvore de trabalho, não o conteúdo em
  stage. Erro num arquivo modificado ou novo que não entra no commit também bloqueia (a mensagem
  avisa); corrija, ou guarde o arquivo fora da cópia. **Limite conhecido:** arquivo com erro em stage,
  mas já corrigido no disco e não readicionado, passa (o commit leva a versão com erro). O gate
  completo, `./scripts/gates.sh`, tem o mesmo comportamento.
- **Variáveis do Git:** dentro do hook o Git exporta `GIT_DIR` (em worktree), `GIT_INDEX_FILE`
  (temporário em `git commit -a` e `git commit <arquivo>`), `GIT_PREFIX` etc. O hook as remove antes
  dos gates, e `scripts/lib/identidade.mjs` e a guarda de cobertura também as ignoram: a cópia é
  sempre a pasta. A lista da guarda vem do índice mais `--others` (disco), então nenhum arquivo novo
  some com índice temporário.
- **Sem `node_modules`:** o `gates.sh` roda `npm ci` dentro do hook (o hook avisa; demora na primeira
  vez e precisa de rede). Para preparar antes: `./scripts/up.sh`.
- **Pular:** `git commit --no-verify` não roda o hook. Ele é a primeira barreira, não a única: o gate
  completo continua sendo `./scripts/gates.sh`.

## Proteções

Valem para todas as regras.

- **Comentário não desliga regra.** `linterOptions.noInlineConfig` nas duas configs do ESLint: um
  `eslint-disable` (linha, próxima linha, bloco) é ignorado, a violação aparece e o próprio
  comentário vira warning (G2). `@ts-ignore`, `@ts-nocheck` e `@ts-expect-error` são acusados como
  G1 pela regra `@typescript-eslint/ban-ts-comment`. R3 acusa as quatro diretivas por conta própria.
- **Nenhum arquivo invisível (guarda de cobertura).** Os arquivos de `api/src` e `web/src` listados
  por `git ls-files --cached --others --exclude-standard` (rastreados e novos, respeitando o
  `.gitignore`) são comparados com o que cada ferramenta analisou: o `--listFiles` do `tsc` (falta →
  `G1 <arquivo>`, extensões `ts, tsx, mts, cts`), a lista de arquivos do JSON do ESLint (falta →
  `G2`, as mesmas mais `js, jsx, mjs, cjs`) e os módulos do dependency-cruiser (falta → um por ID da
  verificação). Extensão sem diferenciar maiúsculas: `p.TS` também é código. Pastas com ponto e
  `.d.ts` próprios estão no `include` dos tsconfig. O `git ls-files` tem prazo de 60 s; se falha, a
  guarda acusa no arquivo de config.
- **Link simbólico quebrado** em `api/src` ou `web/src` faz o ESLint abortar: sai `G1`/`G2` na config
  e `G2 <link>`. Os detalhes do resto do lint se perdem nessa rodada (limitação do ESLint).
- **Prazo por verificação** (`prazo`, padrão 300 s; testes 900 s; knip 600 s): ao estourar, o grupo
  do comando leva SIGTERM e, 5 s depois, SIGKILL, e a verificação vira uma violação por ID.
- **Ferramenta ou coletor que quebra** (sem JSON, código inesperado, coletor que lança, que devolve
  algo fora do contrato `{ id, arquivo, detalhe }` ou que não responde em 30 s, como um import
  pendurado) vira violação de cada ID da verificação, no arquivo de config; as outras verificações
  saem normalmente.
- **ESLint global no PATH.** Sem `api/node_modules/.bin/eslint`, o `npm run lint` acharia um `eslint`
  do sistema, que falha e vira `G1`/`G2` na config. A garantia é a instalação local por `npm ci`.

## Como reproduzir G1 a G10

O jeito completo é o kit (exige `git status` limpo, porque planta e desfaz os arquivos):

```bash
bash kit-gates/verificar.sh . "./scripts/gates.sh"       # todas
bash kit-gates/verificar.sh . "./scripts/gates.sh" G4    # só uma regra
```

O resultado esperado é `barrada` em todas e código 0 (veja `kit-gates/README.md`). À mão, cada seção
abaixo traz um comando que cria um arquivo novo; rode `./scripts/gates.sh`, confira a linha e apague
o arquivo pelo caminho que o comando criou. Junto da linha da regra sai `G10` (arquivo novo sem uso).

## G1

**Tipos.**

- **Invariante:** zero erro de tipo em `api/` e `web/`.
- **Motivação:** enunciado (invariante 1). O legado compilava por acaso, com `any` espalhado.
- **Ferramenta:** `tsc --noEmit --pretty false --listFiles` em cada projeto (coletor
  `scripts/gates/tsc.mjs`) e, na API, uma segunda passada só das declarações próprias
  (`api/tsconfig.dts.json`, `**/*.d.{ts,mts,cts}` fora de `node_modules` e `dist`, com
  `skipLibCheck: false`). As diretivas `@ts-*` saem como G1 pelo ESLint.
- **Pega:** todo erro de tipo, com o arquivo; erro sem arquivo cai no tsconfig; arquivo de `src/` que
  o `tsc` não listou (guarda); `.d.ts` próprio quebrado (o front usa `skipLibCheck: false`; a API não
  pode, porque os tipos do vitest não resolvem com `moduleResolution` node10, daí a segunda passada).
  Na passada de declarações, TS18003 (nenhum arquivo) só é aceito quando é o único erro.
- **Fica de fora:** `web/vite.config.ts` passa pelo lint, mas não pelo `tsc` (o tsconfig do front
  cobre `src/`). Formas de diretiva que o TypeScript não honra (`/* @ts-nocheck */`, diretiva depois
  de código) não escondem nada, e o `tsc` acusa.
- **Reproduzir:** `printf "export const total: number = 'muitos'\n" > api/src/services/zz-tipo.ts`
  → `G1 api/src/services/zz-tipo.ts`.

## G2

**Lint.**

- **Invariante:** lint sem erro e sem warning em `api/` e `web/` (`--max-warnings 0`).
- **Motivação:** enunciado (invariante 2): variável sem uso, import sem uso e `any` explícito.
- **Ferramenta:** ESLint com typescript-eslint, `npm run lint -- --format json` em cada projeto
  (coletor `scripts/gates/eslint.mjs`). Cobre a pasta inteira (em `api/`: `src/`, `prisma/`, `test/` e
  as configs; em `web/`: `src/`, `vite.config.ts` e as configs), extensões `ts, tsx, mts, cts, js,
  jsx, mjs, cjs`.
- **Pega:** `no-unused-vars` com `vars: all`, `args: all`, `caughtErrors: all` (inclusive erro de
  `catch`) e `no-explicit-any` em qualquer posição. Warning conta. Erro de parsing e mensagem sem
  regra também são G2.
- **Fica de fora, por decisão:** o parâmetro iniciado por `_` (assinatura imposta por framework,
  como o tratador de erro do Express); variável, import e erro de `catch` não têm exceção (quem não
  usa o erro escreve `catch {}`). Nada de estilo. O lint roda sem informação de tipos (as regras são
  sintáticas, e cada projeto leva menos de 1 s); se uma regra futura precisar de tipos, liga-se
  `projectService` só para ela.
- **Reproduzir:** `printf "export function f(x: any) {\n  return 1\n}\n" > api/src/services/zz-lint.ts`
  → `G2 api/src/services/zz-lint.ts`.

## G3

**Testes.**

- **Invariante:** os testes unitários `api/src/**/*.test.ts` rodam e passam.
- **Motivação:** enunciado (invariante 3).
- **Ferramenta:** vitest (`npm test -- --reporter=json`, coletor `scripts/gates/vitest.mjs`), config
  `api/vitest.config.mts` com `allowOnly: false` (um `it.only` esconderia o vizinho).
- **Pega:** teste falhando e arquivo que não carrega (`G3 <arquivo de teste>`); arquivo em que nenhum
  teste rodou (tudo `skip`/`todo`, inclusive `describe.skip` por fora); zero testes encontrados
  (`G3 api/vitest.config.mts`).
- **Fica de fora:** um `it.skip` ao lado de testes que rodam; os testes de integração
  (`api/test/integration/`, precisam de banco) não fazem parte dos gates.
- **Reproduzir:** `printf "import { it, expect } from 'vitest'\nit('falha', () => expect(1).toBe(2))\n" > api/src/services/zz.test.ts`
  → `G3 api/src/services/zz.test.ts`.

## Regras de import

O que vale para G4, G6 (parte), G7, G8, G9 e R5. Ferramenta: dependency-cruiser 18.9.0
(`npm run depcruise -- --output-type json`, coletor `scripts/gates/depcruise.mjs`), rodando pela raiz
de cada projeto (`depcruise .`), com `tsPreCompilationDeps: true`: `import type`,
`import { type X }`, `export type {} from` e `typeof import('x')` contam. As regras casam o caminho
resolvido (`node_modules/@types/express`, `node_modules/.prisma/client`) e o nome como escrito
(`^openai(/|$)`, `^(../)+api(/|$)`), que é o que fica quando o módulo não resolve. Toda forma de
importar conta: `import`, `export ... from`, `require()`, `import()` e subcaminhos
(`openai/resources`, `@prisma/client/runtime/library`).

Sobre a instalação: o dependency-cruiser fixa `semver` 7.8.6 exato; para o lock da API mudar só por
acréscimo, essa versão fica aninhada em `node_modules/dependency-cruiser/node_modules/semver` (o 7.8.5
içado continua servindo `jsonwebtoken` e `typescript-eslint`).

**Fica de fora, por decisão** (nenhuma análise estática por import cobre): módulo escolhido em tempo
de execução (`require.resolve('express')`, alias de `require`, `module.require`,
`createRequire(...)('express')`, `import('ex' + 'press')`, `eval`); tipo importado por JSDoc em
arquivo `.js`; reexportação por arquivo intermediário fora da pasta vigiada (o gate olha quem importa
o módulo proibido; checar o alcance transitivo acusaria o caminho permitido `http/` → `services/` →
`repositories/`); arquivo numa pasta `node_modules/` criada dentro de `src/` (ignorada por Git, ESLint
e dependency-cruiser).

## G4

**Rota sem banco.**

- **Invariante:** nada em `api/src/http/` importa `@prisma/client` nem `api/src/repositories/`.
- **Motivação:** as rotas do legado falavam direto com o Prisma (attachments, auth, health, stats,
  tickets).
- **Ferramenta:** regra `g4-http-sem-prisma-nem-repositorio` em `api/.dependency-cruiser.cjs`
  (veja [Regras de import](#regras-de-import)).
- **Reproduzir:** `printf "import type { PrismaClient } from '@prisma/client'\nexport type B = PrismaClient\n" > api/src/http/zz-banco.ts`
  → `G4 api/src/http/zz-banco.ts`.

## G5

**Ambiente só na config.**

- **Invariante:** em `api/src/`, `process` só em `api/src/config/`; em `web/src/`, `import.meta` só
  em `web/src/config/`.
- **Motivação:** o legado lia `process.env` em seis arquivos da API e `import.meta.env` em três do
  front (`docs/linha-de-base.md`).
- **Ferramenta:** regra `balcao/g5-ambiente-so-na-config` do plugin local
  (`scripts/gates/plugin-eslint.mjs`), ligada em `src/**` menos `src/config/**` (por `ignores`).
- **Pega (escrita pela raiz, não pela forma):** toda referência ao identificador `process` (inclusive
  variável ou parâmetro local com esse nome: raro, e acusar é o lado seguro); `globalThis`/`global`
  em qualquer uso que não seja um membro de nome fixo diferente de `process` (`globalThis.process`,
  `globalThis['process']`, `globalThis[k]`, `const g = globalThis`); import, export, `require`,
  `import()` e `typeof import()` de `process`/`node:process`; todo `import.meta`. Posições exóticas
  (rótulo, membro de enum, nome importado com `as`) contam como referência.
- **Fica de fora:** nome de propriedade (`obj.process`, `{ process: 1 }`, campo de tipo ou classe) e
  o `global` de `declare global { ... }` (forma padrão de tipar `req.user` e `Window`).
- **Reproduzir:** `printf "export const porta = process.env.PORT\n" > api/src/services/zz-env.ts`
  → `G5 api/src/services/zz-env.ts`.

## G6

**Serviço sem HTTP.**

- **Invariante:** nada em `api/src/services/` importa `express`, `multer` ou `api/src/http/`, nem só
  de tipo.
- **Motivação:** os serviços do legado lançavam `HttpError` e recebiam `Request`; não eram testáveis
  sem servidor.
- **Ferramenta:** `g6-servico-sem-http` no dependency-cruiser (veja
  [Regras de import](#regras-de-import)) e, no lint, `balcao/g6-servico-sem-express-global` (só em
  `src/services/`): o namespace global `Express` (`Express.Multer.File`, `extends Express.Request`)
  traz os tipos de express/multer sem nenhum import, e o dependency-cruiser não o vê. Nome de
  propriedade (`o.Express`) não conta. A [R5](#r5) estende a proibição de express e multer ao resto
  de `api/src/`, então um import de express num serviço sai como G6 e R5.
- **Reproduzir:** `printf "import type { Request } from 'express'\nexport type R = Request\n" > api/src/services/zz-http.ts`
  → `G6 api/src/services/zz-http.ts` (e `R5`).

## G7

**OpenAI só na integração.**

- **Invariante:** o pacote `openai` só é importado em `api/src/integrations/` (no front, nunca).
- **Motivação:** a rota de sugestão do legado chamava a OpenAI direto; o modo fake e a troca de
  provedor precisam de um lugar só.
- **Ferramenta:** regra `g7-openai-so-em-integrations` nos dois projetos; no front casa pelo nome
  escrito, porque `openai` nem está instalado lá.
- **Reproduzir:** `printf "import type OpenAI from 'openai'\nexport type C = OpenAI\n" > api/src/jobs/zz-ia.ts`
  → `G7 api/src/jobs/zz-ia.ts`.

## G8

**Front sem API.**

- **Invariante:** nada em `web/` (inclusive `web/vite.config.ts`) importa arquivo de `api/`, nem só de
  tipo.
- **Motivação:** o front do legado importava tipos de `api/src/domain/`; o contrato entre os dois é o
  HTTP.
- **Ferramenta:** regra `g8-web-sem-api` em `web/.dependency-cruiser.cjs`; o import para fora de
  `web/` é resolvido e acusado, mas não percorrido. Import que não resolve: o coletor resolve o
  caminho escrito a partir da pasta de quem importa e só é G8 se cair em `api/` (`web/src/pages/x.ts`
  → `../api/inexistente` cai em `web/src/api/` e fica só com o G1 do `tsc`). Import não resolvido que
  nenhuma regra cita (ex.: `@prisma/client` em `web/src`) também é só G1.
- **Reproduzir:** `printf "import type { DomainError } from '../../api/src/domain/errors'\nexport type E = DomainError\n" > web/src/zz-api.ts`
  → `G8 web/src/zz-api.ts`.

## G9

**Sem ciclo.**

- **Invariante:** nenhum import circular em `api/src/` nem em `web/src/`, de qualquer tamanho,
  inclusive só de tipos.
- **Motivação:** `ticket-service` e `notification-service` se importavam no legado.
- **Ferramenta:** regra `g9-sem-ciclo` nos dois projetos; todos os arquivos do ciclo saem na lista.
- **Reproduzir:** `printf "import { b } from './zz-b'\nexport const a = () => b\n" > api/src/services/zz-a.ts`
  e `printf "import { a } from './zz-a'\nexport const b = () => a\n" > api/src/services/zz-b.ts`
  → `G9` nos dois.

## G10

**Nada sem uso.**

- **Invariante:** nenhum arquivo, export (inclusive de tipo) ou dependência declarada sem uso em
  `api/` e `web/`.
- **Motivação:** o legado tinha `api/src/utils/legacy-sla.ts` sem importador, exports sem uso e
  `lodash`/`axios` sobrando.
- **Ferramentas:** knip (`npm run knip -- --reporter json`, coletor `scripts/gates/knip.mjs`,
  configs `api/knip.jsonc` e `web/knip.jsonc`, sem `ignore` e sem exceção de dependência); para
  arquivo que não é código (`.css`, `.json`, sem extensão), que o knip não lê, o dependency-cruiser de
  novo (coletor `scripts/gates/orfaos.mjs`); e a regra de lint `balcao/g10-sem-tag-que-esconde-export`,
  porque o knip deixa de acusar, sem opção para desligar, o export anotado com `@public`, `@beta` ou
  `@alias` (a regra acusa a tag em qualquer comentário; `@internal` só esconde em `--production`,
  que os gates não usam).
- **Pega:** arquivo sem uso (`G10 <arquivo>`), export/tipo/enum/default sem uso (inclusive usado só
  no próprio arquivo: `ignoreExportsUsedInFile: false`), dependência sem uso
  (`G10 <projeto>/package.json <nome>`), dependência usada e não declarada, binário não declarado,
  import que não resolve; `peerDependencies`, `optionalDependencies` e `bundledDependencies` (o
  coletor acusa mesmo sem o knip rodar: aplicação declara em `dependencies` ou `devDependencies`).
  Pontos de entrada: na API `src/main.ts`, `src/jobs/triage-worker.ts`, `prisma/seed.ts` e os testes;
  no front `index.html` → `src/main.tsx` e `vite.config.ts`.
- **Fica de fora, por decisão:** export usado só pelo teste (no modo padrão do knip o teste é ponto de
  entrada e conta como uso; o export que nem o teste usa, caso `G10-c` do kit, é acusado; com
  `includeEntryExports: true`, nem export de ponto de entrada escapa); `.d.ts` ambiente sem `export`
  (`declare module`, `declare global`) e o que é declarado dentro deles; membro de classe sem uso (o
  knip 6 não reporta); `server.js` na raiz da API continua ponto de entrada do plugin do knip; arquivo
  que não é código citado só pelo `index.html` ou por `url()` de CSS seria acusado como sem uso (o
  dependency-cruiser não lê esses arquivos).
- **Cuidado ao corrigir:** augmentation de tipo (`declare global { namespace Express … }`) fica em
  arquivo `.d.ts`; num `.ts` solto, sem importador, vira arquivo sem uso.
- **Reproduzir:** `printf "export const sobra = 1\n" > web/src/utils/zz-sobra.ts`
  → `G10 web/src/utils/zz-sobra.ts`.

## Exemplos

As regras próprias (R1 a R8) protegem o que foi descoberto no Balcão e que as dez invariantes não
cobrem. Cada uma tem um exemplo de violação versionado em `gates/violacoes/`, no formato do
`kit-gates/` (pasta com `manifesto` e `arquivos/<caminho>.modelo`; o `.modelo` impede que qualquer
ferramenta o analise). Todo exemplo cria arquivo novo, nunca edita arquivo versionado, com uma
exceção: a R7 é sobre um documento que já existe, e o exemplo dela é um `arquivos/<caminho>.acrescimo`,
acrescentado ao fim de `docs/incidentes.md`. O `aplicar` recusa se o arquivo já termina com o
acréscimo; o `desfazer` corta o acréscimo só se o arquivo ainda termina exatamente com ele (devolvendo
os bytes de antes) e, se ele foi editado depois, avisa e não mexe. Atenção: enquanto aplicado, o
exemplo da R7 deixa um arquivo versionado modificado, e o hook (só `--rapido`, sem R7) não barra o
commit; rode `./scripts/violacao.sh R7 desfazer` antes de commitar.

```bash
./scripts/violacao.sh --help            # uso e lista dos exemplos
./scripts/violacao.sh R1 aplicar        # planta (recusa se o destino já existe)
./scripts/gates.sh                      # falha com a linha "R1 <arquivo>"
./scripts/violacao.sh R1 desfazer       # remove o que o exemplo criou; git status volta ao que era
```

- Junto da linha da regra aplicada podem sair outras do mesmo arquivo: `G10` (exemplo de código que é
  arquivo novo sem uso; o da R8 é um teste, entrada do knip, e sai sozinho) e, no exemplo da R3, `G1`
  (a diretiva `@ts-ignore`). A linha que importa é a da regra aplicada.
- Aplique um exemplo por vez e não rode dois `violacao.sh` ao mesmo tempo na mesma cópia: o script não
  tem trava.
- O `desfazer` só apaga arquivo idêntico ao modelo e só as pastas que o `aplicar` criou (anotadas em
  `.balcao/violacoes/<ID>.pastas`; sem a anotação, apaga as pastas vazias acima do arquivo). Se algo
  não pôde ser apagado, ele avisa, sai com 1 e mantém a anotação para a próxima tentativa.
- O kit não lê `gates/violacoes/`: o `kit-gates/verificar.sh` só procura violações na pasta dele
  (`kit-gates/violacoes/`), sem opção para outra.

## R1

**Sem endereço fixo fora da config.**

- **Invariante:** em `api/src/` (fora de `api/src/config/`) e em `web/src/` (fora de
  `web/src/config/`), nenhum literal com `localhost`, `127.0.0.1`, `0.0.0.0`, `::1` ou caminho
  absoluto em `/tmp`. Vale para testes também.
- **Motivação:** o legado tinha `http://localhost:5173` no CORS (`api/src/http/app.ts`),
  `http://localhost:4000` em três arquivos do front e `/tmp/balcao/uploads` no serviço de anexos
  (`docs/linha-de-base.md`, "Endereços e caminhos fixos"). Era isso que impedia duas cópias de subir
  juntas; G5 não pega, porque não há `process.env` envolvido.
- **Ferramenta:** regra `balcao/r1-sem-endereco-fixo` do plugin local, ligada no mesmo bloco da G5
  (`src/**` menos `src/config/**`) em `api/eslint.config.mjs` e `web/eslint.config.mjs`.
- **Pega:** todo texto literal do código: string (inclusive com escape, `'local\x68ost'`), tipo
  literal, `import` de `/tmp/...`, cada trecho de template literal e o template inteiro com as
  expressões trocadas por nada (`` `http://${'x'}localhost:3000` `` e `` `http://local${''}host` ``
  são acusados), soma de literais (`'http://local' + 'host'`), atributo e texto de JSX. `localhost`
  sem diferenciar maiúsculas e com subdomínio (`api.localhost`); todo `127.x.x.x`; `[::1]` e `::1`;
  `/tmp`, `/tmp/...` e `file:///tmp/...`.
- **Fica de fora, por decisão:** comentário; a pasta de config de cada lado (onde moram os padrões da
  spec 02); `api/test/` e `api/prisma/` (fora de `api/src/`); arquivo que não é código (`.json`,
  `.css`, `.html`) dentro de `src/`, porque não passa pelo lint; outro nome que só contém a palavra
  (`localhostname`, `meulocalhost`, `10.0.0.0`, `/var/tmp`, `/tmpx`, `/api/tmp`, `./tmp`, `tmp`);
  valor montado em tempo de execução (`os.tmpdir()`, variável); outras grafias do loopback
  (`0:0:0:0:0:0:0:1`, `2130706433`). `web/vite.config.ts` fica fora de `web/src/`.
- **Reproduzir:** `./scripts/violacao.sh R1 aplicar` cria `web/src/api/endereco-do-anexo.ts`
  (o endereço da API fixo, como o legado fazia) → `R1 web/src/api/endereco-do-anexo.ts` (e `G10`,
  por ser arquivo novo); depois `./scripts/violacao.sh R1 desfazer`.

## R2

**PrismaClient só na camada de dados.**

- **Invariante:** em `api/src/`, `PrismaClient` só é instanciado em `api/src/repositories/` (hoje,
  `createPrismaClient` em `api/src/repositories/prisma.ts`, chamado pela composição).
- **Motivação:** o worker do legado criava o próprio `PrismaClient`, com a URL lida direto do
  ambiente, por fora da camada de dados e da config. Cada cliente novo abre outro pool de conexões e
  escapa das regras de camada (G4 só olha `http/`).
- **Ferramenta:** regra `balcao/r2-prisma-client-so-em-repositorios`, ligada em `src/**` menos
  `src/repositories/**` em `api/eslint.config.mjs`. Quem pode chamar a fábrica `createPrismaClient` é
  assunto da [R5](#r5).
- **Pega:** `new` e `extends` (classe declarada ou expressão) de: `PrismaClient`; acesso por membro
  (`Prisma.PrismaClient`, `pc.PrismaClient` de `import * as pc`, `require('@prisma/client').PrismaClient`);
  alias de import (`import { PrismaClient as P }`, `import P = Prisma.PrismaClient`); desestruturação
  (`const { PrismaClient: P } = require(...)`); cópia (`const A = PrismaClient; const B = A`);
  embrulhos que não mudam o valor (`as`, `!`, parênteses). Vale para teste (`*.test.ts`) e para
  qualquer pasta de `src/` fora de `repositories/`, inclusive `composition.ts` e `jobs/`.
- **Fica de fora, por decisão:** `api/prisma/seed.ts` e `api/test/` (entradas de linha de comando e
  de teste, não código da aplicação); uso só como tipo (`import type { PrismaClient }`, anotação de
  parâmetro); outras classes do pacote (`Prisma.PrismaClientKnownRequestError`); construção indireta
  (`Reflect.construct`, fábrica de terceiros). Um nome local `PrismaClient` sem relação com o Prisma
  também é acusado (raro; acusar é o lado seguro).
- **Reproduzir:** `./scripts/violacao.sh R2 aplicar` cria `api/src/jobs/limpeza-de-anexos.ts` (um job
  com cliente próprio, como o worker do legado) → `R2 api/src/jobs/limpeza-de-anexos.ts` (e `G10`);
  depois `./scripts/violacao.sh R2 desfazer`.

## R3

**Nenhuma supressão.**

- **Invariante:** nenhum `eslint-disable` (todas as variantes), `@ts-ignore`, `@ts-expect-error` ou
  `@ts-nocheck` em `api/src/` e `web/src/`.
- **Motivação:** os gates acendem o código inteiro, e a saída mais barata para um agente é silenciar
  a regra. A entrega proíbe supressão; o gate torna a proibição mecânica, com ID próprio.
- **Ferramenta:** verificador Node `scripts/gates/supressao.mjs` (verificador e coletor), que não
  depende do lint: a própria diretiva desligaria a regra de lint naquele arquivo. Lista os arquivos
  com `git ls-files --cached --others --exclude-standard -- api/src web/src`, o mesmo critério da
  guarda de cobertura.
- **Pega:** as quatro diretivas em qualquer lugar do texto de qualquer arquivo dessas pastas
  (comentário de linha ou de bloco, JSX, `.tsx`, `.css`), rastreado ou novo ainda não adicionado,
  sem diferenciar maiúsculas (o TypeScript aceita `@TS-NOCHECK`). `eslint-disable-line` e
  `eslint-disable-next-line` contêm `eslint-disable`. Arquivo ilegível (permissão, link para arquivo
  ilegível) sai como `R3 <arquivo>` ("ilegível"), e os outros continuam sendo verificados.
- **Fica de fora, por decisão:** arquivo ignorado pelo `.gitignore`; tudo fora de `api/src/` e
  `web/src/` (`scripts/`, `docs/`, `api/test/`, `web/vite.config.ts`). A busca é textual de
  propósito, igual ao `git grep` com que a entrega é conferida: a palavra numa string comum dentro de
  `api/src` ou `web/src` também é acusada (a aplicação não tem motivo para escrevê-la; os testes do
  verificador ficam em `scripts/gates/`). Outros comentários de configuração do ESLint
  (`/* eslint regra: off */`) já são inócuos por `noInlineConfig` e saem como G2.
- **Conferência da entrega:** `git grep -n -E "eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck" -- api/src web/src`
  não encontra nada.
- **Reproduzir:** `./scripts/violacao.sh R3 aplicar` cria `api/src/services/prazo-sem-checagem.ts`
  (um `@ts-ignore` escondendo erro de tipo) → `R3 api/src/services/prazo-sem-checagem.ts` (e `G1`,
  da diretiva, e `G10`); depois `./scripts/violacao.sh R3 desfazer`.

## R4

**AGENTS.md curto e verdadeiro.**

- **Invariante:** todo `AGENTS.md` do repositório (o da raiz, obrigatório, e qualquer outro em
  subpasta) tem no máximo 60 linhas e só cita caminho e script npm que existem.
- **Motivação:** a documentação para agentes do legado mentia: o `CLAUDE.md` legado mandava rodar
  `npm run migrate` (não existe esse script), punha os testes em `api/tests/` (a pasta é `api/test/`) e
  descrevia pastas que não existem (`api/src/controllers/`, `web/src/store/`); a lista completa está em
  [auditoria-claude-md.md](auditoria-claude-md.md). O índice só vale se continuar curto e verdadeiro.
- **Ferramenta:** verificador Node `scripts/gates/agents-md.mjs` (verificador e coletor). A lista de
  exclusões fica nele, com o motivo de cada item.
- **Quais arquivos:** os de nome exato `AGENTS.md` listados por
  `git ls-files --cached --others --exclude-standard` (rastreados e novos ainda não adicionados,
  respeitando o `.gitignore`, que cobre `node_modules/` e `.balcao/`), fora de `kit-gates/` e
  `blackbox/`.
- **O que é conferido** em cada trecho entre crases e em cada linha de bloco de código cercado:
  - o caminho do comando: o trecho sem o `./` inicial, sem a `#âncora` (`docs/gates.md#r1` vale
    `docs/gates.md`) e sem os argumentos (`./scripts/violacao.sh R1 aplicar` → `scripts/violacao.sh`;
    com interpretador, como `bash x.sh` ou `node x.mjs`, o primeiro argumento que não é opção), se
    contiver `/` ou terminar em `.md`, `.sh`, `.ts`, `.tsx`, `.mjs`, `.js`, `.json`, `.yml`,
    `.prisma`, `.css` ou `.html`;
  - em cada comando do trecho (separados por `&&`, `||`, `;`, `|`): a pasta de `cd <pasta>` e o
    script de `npm run <nome>` (e de `npm test`), procurado nos `scripts` do `package.json` da pasta
    do `cd` anterior no mesmo trecho; sem `cd`, basta existir em algum `package.json` listado
    (`api/`, `web/`, `blackbox/`). `npm run migrate` é acusado; `cd api && npm run test` não.
  - Também o alvo de link Markdown relativo, sem a `#âncora`.
- **De onde se resolve:** caminho e pasta entre crases, a partir da raiz; num `AGENTS.md` de subpasta,
  vale também a partir da pasta dele. Link Markdown, só a partir da pasta do arquivo, como o Markdown
  faz.
- **"Existe":** é um arquivo dessa mesma listagem (e está no disco) ou uma pasta que contém um. Por
  isso o resultado é determinístico: o mesmo commit dá o mesmo resultado com ou sem ambiente no ar e
  com ou sem `node_modules`; um arquivo ignorado (`api/.env`, `dist/`) não conta como existente,
  esteja ou não no disco. Arquivo ilegível (o `AGENTS.md` ou um `package.json`) vira achado e o resto
  é verificado.
- **Fica de fora:** placeholder entre `<` e `>`; URL e endereço Git (`git@github.com:org/repo.git`);
  glob (`*`, `{`); identificador de código (`process.env`, `import.meta.env`: `.env` não é extensão
  da lista); pacote com escopo (`@prisma/client`); caminho absoluto ou da home (`/api/health` é rota
  HTTP); variável de shell; estado gerado em tempo de execução (`.balcao/`, `node_modules/`); os
  argumentos de um comando além do primeiro caminho; outros comandos (`npx`, `git`, `docker`, `npm`
  sem `run`/`test`) e se o comando funciona de verdade. Arquivo `agents.md` (outra grafia) não é lido.
- **Reproduzir:** `./scripts/violacao.sh R4 aplicar` cria `api/prisma/AGENTS.md`, que cita um script
  inexistente → `R4 api/prisma/AGENTS.md`; depois `./scripts/violacao.sh R4 desfazer`.

## R5

**Fronteiras da composição: integração, cliente Prisma e express.**

- **Invariante** (para todo arquivo da API, não só para `api/src/composition.ts`; "composição" é o
  arquivo `api/src/composition.ts` ou uma pasta `api/src/composition/`):
  - (a) `api/src/integrations/` só é importado pela composição e pela própria `integrations/` (e
    seus testes);
  - (b) a fábrica do cliente Prisma (`api/src/repositories/prisma.ts`) só é importada pela
    composição, por `api/src/repositories/` e pelos testes de `api/test/`;
  - (c) `express` e `multer` (e os tipos deles: `@types/…`, `express-serve-static-core`) só são
    importados em `api/src/http/`; generaliza a [G6](#g6) para o resto de `api/src/` (composição,
    `main.ts`, `jobs/`, `domain/`, `repositories/`, `integrations/`, `config/`);
  - (d) a composição não importa `api/src/http/` nem `api/src/jobs/`, e só `api/src/main.ts` e
    `api/src/jobs/` importam a composição.
  Inclusive import só de tipo.
- **Motivação:** a correção do legado (tarefas 10 e 11) criou a composição como único ponto que junta
  repositórios concretos, serviços e integrações, e passou a integração de IA aos serviços por função
  injetada. Sem gate, isso valia só por convenção: um serviço podia voltar a importar
  `integrations/ai-client` (G7 vigia o pacote `openai`, não o caminho), e um segundo ponto de
  montagem com outro nome (`wiring.ts`, `composition2.ts`) podia juntar express, a fábrica do Prisma e
  a integração sem ser acusado.
- **Ferramenta:** dependency-cruiser, cinco regras em `api/.dependency-cruiser.cjs`
  (`r5-integracoes-so-na-composicao`, `r5-fabrica-prisma-so-na-composicao`, `r5-express-so-em-http`,
  `r5-composicao-sem-http-nem-jobs`, `r5-composicao-so-nas-entradas`), todas mapeadas para R5. Roda
  pela raiz da API, então (a), (b) e (d) valem também para `api/prisma/` e `api/test/` (veja
  [Regras de import](#regras-de-import)).
- **Pega:** cada import proibido, com `tsPreCompilationDeps` (o `import type` conta). Um import de
  express num serviço sai como R5 e G6.
- **Fica de fora:** o que fica de fora das [Regras de import](#regras-de-import) (módulo escolhido em
  tempo de execução etc.); express e multer fora de `api/src/` (configs, `api/test/`); um teste da
  própria composição (`composition.test.ts`) pode importá-la.
- **Reproduzir:** `./scripts/violacao.sh R5 aplicar` cria `api/src/services/modo-de-ia.ts`, que
  importa o tipo da integração → `R5 api/src/services/modo-de-ia.ts` (e `G10`); depois
  `./scripts/violacao.sh R5 desfazer`.

## R6

**Rota não monta resposta de erro: erro sai por `DomainError`.**

- **Invariante:** em `api/src/http/routes/` (testes da pasta inclusive), o objeto de resposta só
  recebe status de sucesso, escrito como literal numérico menor que 400. Erro de rota sai por
  `throw new DomainError(code, message)`, que o `asyncHandler` entrega ao tratador central
  (`api/src/http/errors.ts`): status do mapa `DOMAIN_ERROR_STATUS`, corpo `{ error, message }`.
- **Motivação:** sem `HttpError`, um `res.status(4xx)` solto numa rota tiraria o erro do formato e do
  mapa sem nenhum gate perceber; a convenção estava só no [arquitetura.md](arquitetura.md). O legado
  tinha um caso: `api/src/http/routes/health.ts` respondia `503 db_unavailable` à mão. Hoje lança
  `DomainError('db_unavailable', ...)`, com resposta idêntica (teste em
  `api/src/http/routes/health.test.ts`).
- **Ferramenta:** regra `balcao/r6-erro-em-rota-so-por-domain-error` do plugin local, ligada em
  `src/http/routes/**` em `api/eslint.config.mjs`; entra no `--rapido` e no hook. O detalhe de como
  ela acha o objeto e do que acusa está no comentário da regra, em `scripts/gates/plugin-eslint.mjs`.
- **Pega:** o objeto de resposta achado pela posição, não pelo nome (2º parâmetro do handler de
  `router.<verbo>`/`use`, direto, dentro de `asyncHandler(...)` ou por nome de função do arquivo; 3º
  no tratador de erro de quatro parâmetros; parâmetro anotado com o `Response` do express) e as
  variáveis que o recebem. Sobre ele: `status`, `sendStatus` e `writeHead` sem literal menor que 400
  (variável, ternário, expressão; por ponto, colchete, chamada opcional ou `as`), escrita em
  `statusCode`, desestruturação desses nomes, e as formas do Express 4 que também mudam o status
  (`res.json(500, corpo)`, `res.send(404)`, `res.redirect(404, url)`).
- **Fica de fora, por decisão:** `res.json` com corpo de erro e status 200 (a regra olha o status, não
  o corpo); `next(err)` com erro que não é `DomainError` (vira 500 `internal_error` no tratador
  central); helper de erro escrito fora de `routes/` (ou importado de outro arquivo). O resto de
  `api/src/http/` responde por conta própria (autenticação, `notFoundHandler`, `errorHandler`).
  Também fora: o que exige seguir valores pelo programa (handler tirado de objeto, objeto guardado em
  lista ou propriedade, parâmetro de resto) e a manipulação por reflexão, pelo socket ou por `req.res`.
- **Reproduzir:** `./scripts/violacao.sh R6 aplicar` cria `api/src/http/routes/manutencao.ts` (uma
  rota que responde `503` à mão, com o objeto de resposta chamado `resposta`) →
  `R6 api/src/http/routes/manutencao.ts` (e `G10`, por ser arquivo novo); depois
  `./scripts/violacao.sh R6 desfazer`.

## R7

**Registro de incidentes conferido.**

- **Invariante:** em `docs/incidentes.md`, toda entrada `### I-NN` tem uma só linha
  ``- **Commit:** `<hash>` · `<arquivo-chave>` ``; toda entrada tem linha na tabela-resumo com o mesmo
  hash e o mesmo arquivo, e toda linha da tabela tem entrada; o hash tem de 7 a 40 caracteres
  hexadecimais, resolve para um único commit, que é ancestral de `HEAD` e altera o arquivo-chave pelo
  nome citado.
- **Motivação:** o registro só vale se cada hash citado existir e contiver a mudança que barra a
  repetição; a conferência era manual (`git show --stat <hash>` na revisão), e um hash digitado errado,
  um commit fora da `main` ou um histórico reescrito passariam sem ninguém ver.
- **Ferramenta:** verificador Node `scripts/gates/incidentes.mjs` (verificador e coletor, no molde da
  [R4](#r4)). Lê o arquivo do disco; os blocos de código cercado (onde fica o "Modelo de entrada") não
  são lidos, e uma cerca aberta até o fim do arquivo é achado ("cerca de código sem fechar"). A tabela
  é a que tem as colunas `ID`, `Commit` e `Arquivo-chave`. Uma entrada vai até o próximo título de
  nível 1 a 3; um subtítulo `####` dentro dela não a encerra.
- **Ordem da conferência:** (1) formato de cada entrada (linha de commit presente, única e no formato);
  (2) tabela × entradas (linha para cada entrada com o mesmo hash e arquivo, entrada para cada linha,
  ID repetido); (3) formato do hash; (4) histórico, por hash: `git rev-parse --verify --quiet
  <hash>^{commit}` (prefixo ambíguo também falha), `git merge-base --is-ancestor <commit> HEAD` e
  `git diff-tree --no-renames -r -m --root --name-only <commit>` contendo o arquivo-chave. Todo Git roda
  com `-C <raiz>` e sem as variáveis `GIT_*` herdadas (`ambienteSemGit`, como a R4 e a guarda de
  cobertura): dentro de um hook ou de uma worktree, a cópia é sempre a pasta.
- **Pega:** cada problema sai como `R7 docs/incidentes.md`, com o ID da entrada e o motivo no detalhe
  (`I-02: entrada sem linha na tabela-resumo`, ``I-05: commit `abc1234` não altera `scripts/up.sh` ``).
  Sem o arquivo, o achado é o próprio arquivo ausente; fora de um repositório Git, o verificador não
  executa e sai `R7 scripts/gates/incidentes.mjs`.
- **Clone raso:** com `git rev-parse --is-shallow-repository` = `true`, o histórico não está todo na
  cópia: o passo (4) é pulado e sai o aviso "clone raso: registro de incidentes não conferido;
  `git fetch --unshallow` para conferir" (bloco `==> avisos`), sem violação. Os passos (1) a (3)
  continuam valendo. Avisar em vez de reprovar é
  [limite aceito](pontos-em-aberto.md#limites-aceitos) pelo dono.
- **Limite declarado:** a regra confere que o commit toca o arquivo citado, não que a mudança seja a
  descrita na entrada. Também fica de fora o texto das outras linhas da entrada (**O que aconteceu**,
  **Mudança no harness**) e a seção "Erros observados sem mudança no harness", que não tem `### I-NN`.
  Renomeação não é seguida: vale o nome citado. Também não percebe:
  - entrada removida junto com a sua linha da tabela (o registro continua coerente, só menor);
  - commit errado que também toque o arquivo-chave: qualquer commit que o altere satisfaz;
  - entrada dentro de comentário HTML (`<!-- -->`): conta como entrada, como se estivesse visível;
  - em clone raso, o histórico: o CI deve clonar completo (`fetch-depth: 0`) ou rodar
    `git fetch --unshallow` antes dos gates.
- **Reproduzir:** `./scripts/violacao.sh R7 aplicar` acrescenta ao fim de `docs/incidentes.md` a entrada
  `I-99`, sem linha na tabela e citando `0282d08` com o `README.md`, que esse commit não altera →
  `R7 docs/incidentes.md` (dois motivos no detalhe; em clone raso, só o da tabela); depois
  `./scripts/violacao.sh R7 desfazer`.

## R8

**Sem asserção que burla o compilador.**

- **Invariante:** em `api/` e `web/` (todo arquivo que o lint cobre, testes inclusive), nenhuma
  asserção de tipo para `never` (`x as never`, `<never>x`) e nenhuma dupla asserção por `unknown`
  (`x as unknown as T`, `<T><unknown>x`), inclusive com parênteses, `satisfies`, `!` ou vírgula entre
  as duas (`((x as unknown) satisfies unknown)! as T`).
- **Motivação:** as duas formas afirmam um tipo que o compilador não confere: `never` cabe em qualquer
  lugar, e `unknown` aceita tudo e se converte em tudo. Um falso de teste montado assim continua
  compilando quando a assinatura real muda, e o teste passa a mentir. O registro de incidentes
  (`as never` em teste, tarefa 10) apontava a falta desta barreira. O legado tinha cinco casos, todos
  em teste da API, corrigidos sem asserção: serviço real sobre repositório falso completo
  (`attachment-service.test.ts`, `suggestion-service.test.ts`, `http/middlewares/auth.test.ts`),
  subclasse do serviço (`http/routes/health.test.ts`) e app Express de verdade
  (`http/errors.test.ts`).
- **Ferramenta:** regra `balcao/r8-sem-assercao-que-burla-o-tipo` do plugin local, ligada em todo
  arquivo em `api/eslint.config.mjs` e `web/eslint.config.mjs`; entra no `--rapido` e no hook.
  Sintática: olha o tipo escrito na asserção, sem informação de tipos.
- **Pega:** `as never` e `<never>x` em qualquer posição (inclusive `as unknown as never`, em JSX e em
  intersecção, `x as T & never`); a asserção cuja expressão, pulando `satisfies`, `!` e vírgula, é
  outra asserção para `unknown` ou lista de `unknown` (`unknown[]`, `readonly unknown[]`,
  `Array<unknown>`, `ReadonlyArray<unknown>`): `[x] as unknown[] as string[]`.
- **Não acusa:** `as unknown` e `as unknown[]` sozinhos (estreitar depois com checagem é o uso certo), `as const`,
  `as T` simples (o compilador confere a compatibilidade nos dois sentidos), `satisfies`, `never[]` e
  `Array<never>`, `Record<string, never>`, texto e comentário. `as any` (e `as any as T`) é [G2](#g2), pelo
  `no-explicit-any`: a R8 não duplica.
- **Fica de fora, por decisão:** o que exige seguir tipos ou valores, que a regra sintática não vê:
  alias de `never`/`unknown` (`type Nada = never; x as Nada`); valor `unknown` guardado antes da
  segunda asserção (`const u: unknown = x; u as T`); função genérica que devolve `T` a partir de
  `unknown` (`function forcar<T>(x: unknown): T`); `JSON.parse` (devolve `any`) e `Object.assign`
  tipados à vontade; `{} as Servico` (asserção simples a partir de um tipo mais largo, que o compilador
  aceita e que os testes usam para dependência que o caso não alcança); dupla asserção por outro tipo
  largo (`as object as T`, `as {} as T`) ou por `unknown` mais fundo que um nível de lista
  (`as Record<string, unknown> as T`, `as unknown[][] as T`); `never` dentro de união ou de outro tipo.
- **Reproduzir:** `./scripts/violacao.sh R8 aplicar` cria
  `api/src/services/falso-que-cala-o-tipo.test.ts` (um teste com um `TicketService` falso de um
  método só, passado por `as unknown as`) → `R8 api/src/services/falso-que-cala-o-tipo.test.ts`
  (sozinha: o teste passa e é entrada do knip); depois `./scripts/violacao.sh R8 desfazer`.

## Como acrescentar uma regra

1. Escolha a ferramenta. Se é sobre imports, uma regra no `.dependency-cruiser.cjs` do projeto, com
   o nome começando pelo ID em minúsculas (`r5-...`). Se é sobre o código, uma regra no plugin
   `scripts/gates/plugin-eslint.mjs`, ligada no `eslint.config.mjs` do projeto. Se nenhuma serve, um
   verificador Node em `scripts/gates/<nome>.mjs` que exporta `coletar(entrada)` (contrato em
   `scripts/gates/comum.mjs`) e grava o JSON pela linha de comando, como `supressao.mjs`. Coletor não
   importa `scripts/gates/executar.mjs` (é o módulo principal, com `await` no topo: o import nunca
   resolve, e o coletor sai como "não respondeu"). O coletor pode chamar `entrada.avisar(texto)` só para
   degradação do ambiente (como a R7 em clone raso), nunca para achado de código: achado é violação.
2. Ponha a regra no mapa (`scripts/gates/regras-eslint.mjs` ou `scripts/gates/regras-depcruise.mjs`)
   e o ID nos `ids` da verificação em `scripts/gates/verificacoes.mjs` (ferramenta nova: uma entrada
   nova ali, com `rapido: true` só se for tipo ou lint). Os testes cruzam config × mapa × `ids` e
   quebram se faltar um.
3. Escreva os testes (casos válidos e inválidos com a config real) e rode
   `node --test scripts/lib/*.test.mjs scripts/gates/*.test.mjs`.
4. Regra própria: acrescente o exemplo em `gates/violacoes/<ID>-<nome>/`, uma linha na tabela do
   início e uma seção `## <ID>` aqui.
5. Rode `./scripts/gates.sh` (o código tem de passar) e o kit.

## Testes dos gates

```bash
node --test scripts/lib/*.test.mjs scripts/gates/*.test.mjs
```

`scripts/gates/coletores.test.mjs` cobre coletores e executor com saídas reais gravadas em
`scripts/gates/fixtures/`; `scripts/gates/plugin-eslint.test.mjs`, as regras de lint próprias (G5, G6,
G10, R1, R2, R6, R8) pela config real de cada projeto; `scripts/gates/regras-proprias.test.mjs`, os
verificadores R3, R4 e R7 em repositórios Git temporários (a R7 também em clone raso, em worktree e
com `GIT_DIR` herdado de outro repositório), os pares de import da R5, os exemplos de violação e o
`scripts/violacao.sh`. No Node 22, `node --test <pasta>` não aceita pasta: passe os
arquivos.

## Kit de teste dos gates

O `kit-gates/` (do repositório base) planta as violações de G1 a G10, uma por vez, roda o comando de
gates, confere a linha `<ID> <arquivo>` e desfaz tudo. Exige `git status` limpo e dependências
instaladas; a linha de base (gates sem violação) tem de passar.

```bash
bash kit-gates/verificar.sh . "./scripts/gates.sh"
```

Sai com 0 só quando a linha de base passa e todas as violações saem `barrada`. O aviso
`conferir: cita N regras` aparece quando a saída liga o arquivo a mais de 4 regras G (o kit só conta
IDs `G1` a `G10`). Detalhes em `kit-gates/README.md`.
