# Validação final

Os onze passos do fluxo do avaliador (`ENUNCIADO.md`, "Fluxo do avaliador"), como pede a
[spec 15](specs/15-validacao-final.md), executados em 2026-11-28. Depois dos ajustes das specs 16 a
21, a [spec 22](specs/22-revalidacao-e-publicacao.md) pediu os cenários que tinham ficado de fora e
os passos do fluxo de novo: ver [Revalidação depois dos ajustes](#revalidação-depois-dos-ajustes).

> **De onde veio o clone.** As rodadas de validação e a revalidação usaram clones do repositório
> **local**. O envio ao fork foi feito em 2026-11-28 (`git push origin main`, de `e515681` a
> `1e5a943`, sem reescrever histórico), e a conferência a partir da URL do fork está em
> [Conferência a partir do fork](#conferência-a-partir-do-fork).

## Como foi feito

- **Duas rodadas.** A rodada 1 executou os onze passos sobre `dd253fd`. A revisão de QA achou que um
  clone sem identidade do Git não chega ao hook (passo 7); a correção (aviso na subida) entrou em
  `1a5e60d`, e a rodada 2, num clone novo de `1a5e60d`, repetiu os passos afetados e os testes de
  resiliência pedidos pela revisão. A tabela diz qual commit cada passo exercitou.
- **Clone novo:** `git clone <repositório local> copia-a` numa pasta temporária vazia (`<validação>`),
  sem `node_modules`, `.env` nem `.balcao/`; antes da primeira subida, `git config core.hooksPath` não
  existia no clone. A `copia-b` é `git worktree add ../copia-b` feita de dentro da `copia-a`.
- **Caixa-preta do repositório base:** `git clone https://github.com/devfullcycle/mba-ia-desafio-harness-legado base-oficial`
  em outra pasta temporária (`<base-oficial>`, commit `e515681`); a `blackbox/` dele é idêntica à
  deste repositório (`diff -r` sem diferença).
- **Marcadores:** `<validação>`, `<copia-a>`, `<copia-b>` e `<base-oficial>` são as pastas
  temporárias, já apagadas; `<API>`, `<Front>`, `<porta-do-front>`, `<token>` e `<id>` são os valores
  de cada cópia e de cada execução, lidos da saída da subida e das respostas.
- **"Pelo front", sem navegador:** três checagens em cada cópia (spec 15, requisito 3), com `curl`
  contra o Vite e a API da própria cópia: o módulo de config servido, o preflight CORS e o fluxo
  completo pelas mesmas chamadas que `web/src/api/` faz. Nada renderiza as telas: ver
  [pontos-em-aberto.md](pontos-em-aberto.md#limites-aceitos) (limite aceito pelo dono).
- **3a e 3b** são as conferências extras que a spec 15 acrescenta aos onze passos: 3a, os hashes do
  registro de incidentes no clone (`git cat-file -e` e `git show --stat`); 3b, `git status
  --porcelain` vazio depois da subida, dos gates e da derrubada.
- **Ambiente:** Linux, Docker, Node 22.23.5 (asdf). Nenhuma chave de IA (`AI_MODE=fake`,
  `OPENAI_API_KEY` vazia).

## Resultado

| Passo | O que confere | Commit | Resultado |
|---|---|---|---|
| 1 | Subida do clone novo, duas vezes; login do cliente | `dd253fd`; `1a5e60d` (sem identidade do Git) | passou ([por HTTP, sem navegador](pontos-em-aberto.md#limites-aceitos)) |
| 2 | Worktree `copia-b` no ar junto, com portas, banco e anexos próprios | `dd253fd` | passou |
| 3 | Chamado triado como Financeiro / Urgente; anexo só na `copia-a`; isolamento e triagem na `copia-b` | `dd253fd` | passou ([por HTTP, sem navegador](pontos-em-aberto.md#limites-aceitos)) |
| 4 | Caixa-preta do repositório base contra as duas cópias | `dd253fd` | passou |
| 5 | Gates, `kit-gates` com código 0, 22 violações à mão (G1 a G10) barradas | `dd253fd` e `1a5e60d` | passou |
| 6 | Exemplos R1 a R5 fazem os gates falharem (R6 e R7 entraram depois; a [revalidação](#revalidação-depois-dos-ajustes) cobre R1 a R7) | `dd253fd` | passou |
| 7 | Hook bloqueia erro de tipo e variável sem uso | `dd253fd` (`copia-a` e `copia-b`); `1a5e60d` (sem identidade, com o aviso) | passou |
| 8 | Nenhuma supressão; nenhuma exclusão de `api/src` ou `web/src` nas configs | `dd253fd` | passou |
| 9 | Derrubar a `copia-b` não afeta a `copia-a`; a `copia-b` volta; as duas derrubadas | `dd253fd` | passou |
| 10 | `AGENTS.md`, `CLAUDE.md`, comandos e caminhos, hashes dos incidentes, seções do README | `dd253fd` | passou |
| 11 | `ls -d` das pastas e entradas fixas | `dd253fd` | passou |
| 3a | Hash de cada incidente com `git cat-file -e` e `git show --stat` no clone | `dd253fd` e `1a5e60d` | passou |
| 3b | `git status --porcelain` vazio depois da subida, dos gates e da derrubada | `dd253fd` e `1a5e60d` | passou |
| 5a | Publicação: o que faltava enviar ao fork | repositório principal | registrado; envio feito depois, ver [Conferência a partir do fork](#conferência-a-partir-do-fork) |
| extra | Subida com 4000 e 5173 ocupadas por outro processo | `1a5e60d` | passou |

## Passo a passo

### 1. Subida da `copia-a`, duas vezes; login do cliente — passou (por HTTP, sem navegador)

- **Comando:** `./scripts/up.sh` (código 0) e, sem derrubar, `./scripts/up.sh` de novo (código 0);
  `POST <API>/api/auth/login` com `cliente@balcao.dev` / `Cliente@123`.
- **Rodada 1 (`dd253fd`):** primeira subida em 19 s, com `npm ci` em `api/` e `web/`, `seed ok` e o
  hook ativado (`core.hooksPath=.githooks`); saída final `API: http://localhost:4000`,
  `Front: http://localhost:5173`, `Banco: postgresql://balcao:balcao@127.0.0.1:32830/balcao`,
  `Anexos: <copia-a>/.balcao/uploads`, `Logs: <copia-a>/.balcao/logs`. Segunda subida em 9 s:
  "dependências em dia", "seed já aplicada (admin@balcao.dev existe); nada alterado", mesmos
  endereços. O login devolve `token` com `role: customer`.
- **Rodada 2 (`1a5e60d`, clone sem identidade do Git):** `HOME` apontando para uma pasta vazia e
  `GIT_CONFIG_GLOBAL=/dev/null`; no clone, `git config user.name` e `user.email` vazios e
  `git var GIT_AUTHOR_IDENT` com código 128. Primeira subida em 20 s, código 0, com o aviso na etapa
  do hook:

  ```text
  ==> hook do Git
      hook de pre-commit ativo: core.hooksPath=.githooks (tipos e lint antes de cada commit, em todas as worktrees)
      aviso: o Git desta cópia não tem identidade (user.name e user.email); sem ela, git commit para
      em "Author identity unknown" antes de rodar o hook. Configure (nesta cópia; com --global, em todas):
        git config user.name "<nome>"
        git config user.email "<email>"
  ```

  e no resumo final, depois de `Contas:`:

  ```text
    Aviso:    Git sem identidade: git commit para antes do hook. Configure: git config user.name "<nome>" e git config user.email "<email>"
  ```

  Segunda subida em 10 s, código 0, "seed já aplicada", o mesmo aviso nos dois lugares. Login do
  cliente: token, `role: customer`. Depois de configurar a identidade (passo 7), uma terceira subida
  sai sem nenhum aviso de identidade.

### 2. `git worktree add ../copia-b` e subida — passou

- **Comando:** `git worktree add ../copia-b`; `cd ../copia-b && ./scripts/up.sh` (código 0), com a
  `copia-a` no ar.
- **Evidência:** `API: http://localhost:4001`, `Front: http://localhost:5174`, banco na porta
  `32831`, `Anexos: <copia-b>/.balcao/uploads`, identidade `balcao-copia-b-29abfedae4` (a da
  `copia-a` é `balcao-copia-a-01a8735e9f`). Portas, banco e anexos diferentes.

### 3. Chamado, triagem, anexo e isolamento — passou (por HTTP, sem navegador)

Feito pelas mesmas chamadas do front (`web/src/api/auth.ts` e `web/src/api/tickets.ts`), com `Origin`
do front da cópia, nas duas cópias. As chamadas, com marcadores:

```bash
# o que o front serve: o módulo de config e cada módulo de web/src (fora da config)
curl -s <Front>/src/config/index.ts
curl -s <Front>/src/<caminho-do-módulo>          # para cada arquivo de git ls-files 'web/src/*.ts' 'web/src/*.tsx'

# CORS: preflight, repetido com Origin http://localhost:<porta-do-front> e http://127.0.0.1:<porta-do-front>
curl -s -o /dev/null -D - -X OPTIONS <API>/api/auth/login \
  -H 'Origin: <Front>' -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: authorization,content-type'
curl -s -o /dev/null -D - -X OPTIONS <API>/api/tickets/<id>/attachments \
  -H 'Origin: <Front>' -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: authorization,content-type'

# fluxo
curl -s -X POST <API>/api/auth/login -H 'Origin: <Front>' -H 'Content-Type: application/json' \
  -d '{"email":"cliente@balcao.dev","password":"Cliente@123"}'
curl -s -X POST <API>/api/tickets -H 'Origin: <Front>' -H 'Authorization: Bearer <token>' \
  -H 'Content-Type: application/json' \
  -d '{"title":"Fatura em dobro, urgente","description":"Paguei duas vezes a mesma fatura."}'
curl -s <API>/api/tickets/<id> -H 'Origin: <Front>' -H 'Authorization: Bearer <token>'   # a cada 1 s, até 15 s
curl -s -X POST <API>/api/tickets/<id>/attachments -H 'Origin: <Front>' \
  -H 'Authorization: Bearer <token>' -F 'file=@comprovante.txt;type=text/plain'
curl -s <API>/api/tickets -H 'Authorization: Bearer <token>'                             # na outra cópia
```

- **O que o front serve:** `GET <Front>/src/config/index.ts` traz
  `import.meta.env = {..., "VITE_API_URL": "http://localhost:4000"}` na `copia-a` e
  `"VITE_API_URL": "http://localhost:4001"` na `copia-b` (o valor em uso é o da cópia; na `copia-a`
  ele coincide com o padrão do código, por isso a prova decisiva é a `copia-b`). Os outros 14 módulos
  de `web/src`, pedidos ao Vite um a um (sem o source map embutido), não contêm `localhost`,
  `127.0.0.1` nem `http(s)://host:porta`.
- **CORS:** `Access-Control-Allow-Origin` devolve a própria origem para `http://localhost:5173` e
  `http://127.0.0.1:5173` (`copia-a`) e para `http://localhost:5174` e `http://127.0.0.1:5174`
  (`copia-b`), nas duas rotas. Contraprova: com `Origin` do front da outra cópia, a resposta vem sem
  `Access-Control-Allow-Origin`.
- **Fluxo na `copia-a`:** o chamado nasce `pending`; em 1 s, `GET /api/tickets/<id>` devolve
  `triageStatus: done`, `category: billing`, `priority: urgent` (o front mostra "Financeiro /
  prioridade Urgente": `web/src/utils/format.ts` e `triageText` em
  `web/src/pages/TicketDetailPage.tsx`). O anexo `.txt` de 22 bytes em `multipart`: 201. O arquivo
  (`3fffff9b-….txt`) aparece em `<copia-a>/.balcao/uploads` e não em `<copia-b>/.balcao/uploads`.
- **Na `copia-b`:** com o mesmo cliente, `GET /api/tickets` lista só os chamados da seed e o novo da
  própria cópia (nenhum "Fatura em dobro"); `GET /api/tickets/<id da copia-a>` responde 404
  `not_found`. Chamado novo ("Não consigo entrar no sistema") triado em 1 s como `account` / `high`
  pelo worker da `copia-b`; o anexo dele foi só para `<copia-b>/.balcao/uploads`.

### 4. Caixa-preta do repositório base — passou

- **Comando:** em `<base-oficial>/blackbox`: `npm ci`, `API_URL=http://localhost:4000 npm test` e
  `API_URL=http://localhost:4001 npm test`, sem `OPENAI_API_KEY`.
- **Evidência:** as duas: `Test Files 8 passed (8)`, `Tests 51 passed (51)`, código 0.

### 5. Gates, kit e violações escritas à mão — passou

- **Gates:** `./scripts/gates.sh` na `copia-a`: código 0,
  `gates ok (14 verificações, nenhuma violação)`, em `dd253fd` e em `1a5e60d`.
- **Kit:** `bash kit-gates/verificar.sh . "./scripts/gates.sh"`: código 0, `barrada: 19` (G1 a G10),
  "todas as violacoes foram barradas", em `dd253fd` e em `1a5e60d`.
- **Violações à mão:** 22 (16 na rodada 1, 6 na rodada 2), com nomes, pastas e formas diferentes das
  do kit, sempre em arquivos novos dentro das pastas fixas (as de dependência acrescentam uma ao
  `package.json`). Uma por vez: plantar, `./scripts/gates.sh`, conferir a linha `<ID> <arquivo>` na
  lista final impressa, desfazer, `git status --porcelain` vazio. Todas com código 1; o conteúdo de
  cada uma está no [apêndice](#apêndice-violações-escritas-à-mão).

| # | Regra | Forma plantada | Linha na lista final | Outras IDs | Commit |
|---|---|---|---|---|---|
| 1 | G1 | método inexistente em `number`, em `api/src/jobs/` | `G1 api/src/jobs/lote-de-avisos.ts` | G10 | `dd253fd` |
| 2 | G1 | prop JSX com tipo errado (`maxLength="10"`) | `G1 web/src/components/CampoCurto.tsx` | G10 | `dd253fd` |
| 3 | G2 | desestruturação com sobra, em `api/src/domain/` | `G2 api/src/domain/prazo-sla.ts` | G10 | `dd253fd` |
| 4 | G2 | cast `as any` no front | `G2 web/src/utils/largura-tela.ts` | G5, G10 | `dd253fd` |
| 5 | G3 | teste assíncrono com `resolves` errado | `G3 api/src/domain/regra-de-prazo.test.ts` | — | `dd253fd` |
| 6 | G4 | `import type` de `@prisma/client` em `http/routes/` | `G4 api/src/http/routes/resumo-fila.ts` | G10 | `dd253fd` |
| 7 | G4 | `import()` dinâmico de repositório num middleware | `G4 api/src/http/middlewares/carrega-usuario.ts` | G10, R5 | `dd253fd` |
| 8 | G5 | `process['env'][...]` em repositório | `G5 api/src/repositories/limite-consulta.ts` | G10 | `dd253fd` |
| 9 | G5 | `const { MODE } = import.meta.env` numa página | `G5 web/src/pages/RodapeModo.tsx` | G10 | `dd253fd` |
| 10 | G6 | serviço importa `multer` | `G6 api/src/services/tamanho-upload.ts` | G10, R5 | `dd253fd` |
| 11 | G7 | `import type` de `openai/resources/...` em repositório | `G7 api/src/repositories/historico-ia.ts` | G10 | `dd253fd` |
| 12 | G8 | `import()` dinâmico de `api/src/domain/errors` no front | `G8 web/src/components/AvisoErro.tsx` | G10 | `dd253fd` |
| 13 | G9 | ciclo de três arquivos no front | `G9 web/src/utils/passo-um.ts` | G10 | `dd253fd` |
| 14 | G10 | dependência sem uso no front (`is-number`) | `G10 web/package.json is-number` | — | `dd253fd` |
| 15 | G10 | `export type` sem uso em arquivo usado por teste | `G10 api/src/domain/faixa-prioridade.ts` | — | `dd253fd` |
| 16 | G10 | componente React sem uso | `G10 web/src/components/SeloAntigo.tsx` | — | `dd253fd` |
| 17 | G8 | `import type` estático relativo de `api/src/domain/errors` numa página | `G8 web/src/pages/ListaDeCategorias.tsx` | G10 | `1a5e60d` |
| 18 | G10 | dependência sem uso na API (`ms`, já no lock como transitiva) | `G10 api/package.json ms` | — | `1a5e60d` |
| 19 | G9 | ciclo de dois serviços na API | `G9 api/src/services/fila-entrada.ts` e `G9 api/src/services/fila-saida.ts` | G10 | `1a5e60d` |
| 20 | G7 | `import OpenAI from 'openai'` num serviço | `G7 api/src/services/resumo-ia.ts` | G10 | `1a5e60d` |
| 21 | G6 | `import type { Request } from 'express'` num serviço | `G6 api/src/services/origem-pedido.ts` | G10, R5 | `1a5e60d` |
| 22 | G3 | teste síncrono que falha | `G3 api/src/services/calculo-sla.test.ts` | — | `1a5e60d` |

  Rodadas com mais de uma ID mostram que o comando não para na primeira falha. As dependências (14 e
  18) não exigiram rede: o knip lê o `package.json`, e nenhuma instalação foi feita.

### 6. Exemplos das regras próprias — passou

- **Comando:** para cada `R1` a `R5`: `./scripts/violacao.sh <ID> aplicar`, `./scripts/gates.sh`,
  `./scripts/violacao.sh <ID> desfazer`.
- **Evidência:** todos com código 1. R1: `R1 web/src/api/endereco-do-anexo.ts` (+ G10). R2:
  `R2 api/src/jobs/limpeza-de-anexos.ts` (+ G10). R3: `R3 api/src/services/prazo-sem-checagem.ts`
  (+ G1, G10). R4: `R4 api/prisma/AGENTS.md`. R5: `R5 api/src/services/modo-de-ia.ts` (+ G10).
  `git status --porcelain` vazio depois de cada `desfazer`.

### 7. Hook de pre-commit — passou

- **Comando (o do enunciado, sem mudança):**

  ```bash
  printf "export const total: number = 'muitos'\n" > api/src/services/teste-hook.ts
  git add api/src/services/teste-hook.ts && git commit -m "teste do hook"
  git reset -q && rm api/src/services/teste-hook.ts
  printf "export function f(): number {\n  const sobra = 1\n  return 2\n}\n" > api/src/services/teste-hook.ts
  git add api/src/services/teste-hook.ts && git commit -m "teste do hook"
  git reset -q && rm api/src/services/teste-hook.ts
  ```

- **Rodada 1 (`dd253fd`), `copia-a` e `copia-b`:** a primeira tentativa saiu com código 128,
  "Author identity unknown": o clone não tinha identidade do Git e o commit parou **antes** do hook
  (ver [incidentes.md](incidentes.md), I-22). Repetida com
  `git -c user.name=… -c user.email=… commit`: nas duas cópias, os dois commits saem com código 1,
  "COMMIT NÃO FEITO", lista `G1 api/src/services/teste-hook.ts` (tipo) e
  `G2 api/src/services/teste-hook.ts` (variável sem uso); `git log -1` continua no mesmo commit.
- **Rodada 2 (`1a5e60d`), clone sem identidade:** a subida avisou (passo 1). Sem configurar, o commit
  do tipo errado sai com código 128 e "Author identity unknown", como o aviso diz. Depois dos dois
  comandos do aviso (`git config user.name "Validação"` e
  `git config user.email "validacao@exemplo.invalid"`, na cópia), o mesmo roteiro acima: commit do tipo
  errado com código 1 e `G1 api/src/services/teste-hook.ts`; commit da variável sem uso com código 1 e
  `G2 api/src/services/teste-hook.ts`; "COMMIT NÃO FEITO" nos dois; `HEAD` continua em `1a5e60d` e
  `git status --porcelain` vazio.
- **Configuração do hook:** `git config core.hooksPath` = `.githooks`; `.githooks/pre-commit` roda
  `./scripts/gates.sh --rapido` ("G1 tipos (tsc) e G2 lint (ESLint) em api/ e web/").
- **Identidade do Git:** sem `user.name` e `user.email`, o Git recusa o commit antes de chamar
  qualquer hook. Desde `1a5e60d`, a subida avisa disso e mostra os dois comandos; o aviso não impede
  nada: quem o ignora continua sem hook até configurar a identidade.

### 8. Supressões e exclusões — passou

- **Comando:** `git grep -n -E "eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck" -- api/src web/src`.
- **Evidência:** nada encontrado (código 1). Configs conferidas: `api/tsconfig.json` e
  `web/tsconfig.json` incluem `src` inteiro (e as pastas com ponto); `api/knip.jsonc` e `web/knip.jsonc`
  sem `ignore`; ESLint só ignora `dist/**`, e os únicos `ignores` dentro de `src` são as exceções que
  definem a regra (`src/config/**` na G5; `src/repositories/**` na R2); dependency-cruiser só exclui
  `^dist/`. A guarda de cobertura (`orfaos-api`, `orfaos-web`) faz parte dos gates que passaram.

### 9. Derrubar a `copia-b` sem afetar a `copia-a` — passou

- **Comando:** `./scripts/down.sh` na `copia-b`; `curl <API da copia-a>/api/health`; chamado novo na
  `copia-a`; `./scripts/up.sh` na `copia-b`; `./scripts/down.sh` nas duas.
- **Evidência:** a derrubada da `copia-b` encerrou API, worker e front dela (SIGTERM), removeu o
  container e preservou volume, anexos e portas; nenhum processo com a pasta da `copia-b` sobrou; API
  da `copia-b` sem resposta. A `copia-a` seguiu: `{"status":"ok","db":"ok"}` (200), front 200, e um
  chamado novo foi triado (`technical` / `medium`) pelo worker dela. A `copia-b` subiu de novo em
  15 s, nas mesmas portas (4001, 5174), health 200. As duas derrubadas com código 0; depois,
  `./scripts/down.sh --purge` em cada uma apagou volume e `.balcao/`.

### 10. Documentação — passou

- `wc -l AGENTS.md`: 57. `CLAUDE.md` começa com `@AGENTS.md`.
- Todos os 36 caminhos citados no `AGENTS.md` existem no clone (`.balcao/...` depois da subida); os
  comandos rodaram: `./scripts/up.sh`, `./scripts/down.sh`, `./scripts/down.sh --purge`,
  `./scripts/gates.sh`, `./scripts/gates.sh --rapido` (código 0),
  `node scripts/lib/ambiente.mjs obter API_URL` (`http://localhost:4000`),
  `cd blackbox && npm ci && API_URL=<API> npm test` (51 de 51); a âncora `docs/gates.md#g6` existe.
- Incidentes: ver 3a.
- README com todas as seções do Entregável: Como rodar (pré-requisitos, subir/derrubar/gates, o que a
  subida informa), Contas da seed, Gates (regras G1 a G10 e R1 a R5 com ferramenta, como aplicar cada
  exemplo), Decisões (isolamento, correção das violações, documentação para agentes) e o link para o
  registro de incidentes.

### 11. Pastas e entradas fixas — passou

- **Comando:** `ls -d api/src/config api/src/domain api/src/http api/src/services api/src/repositories api/src/integrations api/src/main.ts api/src/jobs/triage-worker.ts web/src web/src/main.tsx`.
- **Evidência:** as dez listadas, código 0.

### 3a. Hashes do registro de incidentes — passou

Conferência extra da spec 15: cada hash citado em [incidentes.md](incidentes.md) existe e mexe no
arquivo que a entrada diz.

- **Comando (no clone):** para cada linha da tabela, `git cat-file -e <hash>^{commit}`,
  `git show --stat <hash>` procurando o arquivo-chave e `git merge-base --is-ancestor <hash> HEAD`.
- **Evidência:** nos clones de `dd253fd` e de `1a5e60d`, as 21 entradas de então (I-01 a I-21; 9
  commits distintos: `0282d08`, `13de6c1`, `27a8b3e`, `4aac6ab`, `5e60eaf`, `86417c7`, `a7a723e`,
  `a7bd072`, `da53319`) existem, estão na `main` e o `--stat` lista o arquivo-chave de cada uma. A I-22,
  escrita depois, cita `1a5e60d`, cujo `git show --stat` lista `scripts/up.sh` (conferido no
  repositório principal). Na época nenhum desses commits estava no fork (ver 5a); depois do envio, a R7
  conferiu no clone do fork as 30 entradas do registro (ver [Conferência a partir do fork](#conferência-a-partir-do-fork)).

### 3b. `git status --porcelain` — passou

Conferência extra da spec 15: nenhum passo deixa arquivo novo ou modificado na cópia. Vazio na
`copia-a` depois das subidas, dos gates, do kit, de cada violação à mão, de cada exemplo R1 a R5, dos
testes do hook, da caixa-preta da própria cópia, da derrubada e do `--purge` (nas duas rodadas); vazio
na `copia-b` depois dos testes do hook e das duas derrubadas; vazio no clone do teste de porta ocupada
depois do `--purge`.

### 5a. Publicação — registrado; envio feito depois

- **Comandos (no repositório principal, em 2026-11-28, antes do commit desta tarefa):**
  `git status --short --branch` → `## main...origin/main [à frente N]`, sem pendência de commit além
  dos arquivos desta tarefa; `git log origin/main..HEAD --oneline` → todos os commits do harness, de
  `2b4cda1` a `1a5e60d`; `git ls-remote origin main` → `e515681`, o commit inicial do repositório base.
- **Leitura, na época:** o fork público não tinha nada deste trabalho. A validação não fez
  `git push`: o envio era decisão do dono.
- **Depois:** o dono autorizou o envio ([spec 22](specs/22-revalidacao-e-publicacao.md), requisito 3),
  feito em 2026-11-28 com `git push origin main` (`e515681..1e5a943`, sem `--force`); em seguida,
  `git log origin/main..HEAD` vazio. O passo 1 e os gates repetidos a partir da URL do fork estão em
  [Conferência a partir do fork](#conferência-a-partir-do-fork).

### Extra. Portas 4000 e 5173 ocupadas por outro processo — passou

- **Comando (`1a5e60d`, clone novo):** dois processos `node -e` que não são do Balcão escutando em 4000
  e 5173 (respondendo "outro processo"); `./scripts/up.sh`; login; config servida; preflight.
- **Evidência:** subida com código 0 em 20 s: "API: porta 4000 ocupada, usando 4001", "front: porta
  5173 ocupada, usando 5174"; `API: http://localhost:4001`, `Front: http://localhost:5174`. Login do
  cliente com token e `role: customer`; o Vite serve `"VITE_API_URL": "http://localhost:4001"`; o
  preflight com `Origin: http://localhost:5174` devolve essa origem. Os dois processos alheios
  continuaram respondendo durante a subida e depois do `./scripts/down.sh --purge` da cópia (que não os
  tocou); foram encerrados pela própria validação.

## Não verificado

Ficaram fora desta validação, nas duas rodadas de 2026-11-28 (o que segue fora depois da
revalidação é limite aceito pelo dono: [pontos-em-aberto.md](pontos-em-aberto.md#limites-aceitos)):

- **macOS:** tudo rodou em Linux. Continua fora (limite aceito).
- **Máquina sem asdf:** sempre Node 22.23.5 do asdf. Revalidado em parte: ver
  [cenário C](#c-node-fora-do-asdf-e-asdf-sem-a-versão--passou-com-correção-e-limite).
- **`core.hooksPath` global de terceiros** (Husky, ferramentas corporativas): revalidado, ver
  [cenário B](#b-corehookspath-global-de-terceiros--passou-com-correção).
- **Caminho com espaço ou acento subido de verdade:** revalidado, ver
  [cenário A](#a-caminho-com-espaço-e-acento--passou).
- **Navegador real:** os passos "pelo front" foram conferidos por HTTP. Continua fora (limite aceito).

## Limpeza

Ao final de cada rodada: `./scripts/down.sh --purge` em cada cópia, `git worktree remove ../copia-b`,
`git branch -d copia-b`, os processos `node -e` do teste de porta encerrados e as pastas temporárias
apagadas. `docker ps -a --filter name=balcao-copia-` e `docker volume ls --filter name=balcao-copia-`
vazios; nenhum processo com a pasta da validação; portas 4000, 4001, 5173 e 5174 livres.

## Revalidação depois dos ajustes

Pedida pela [spec 22](specs/22-revalidacao-e-publicacao.md), requisito 1, e executada em 2026-11-28
(tarefa 25), depois das specs 16 a 21 (lançador, aviso do shell, R6, R7, autenticação e teste de
contrato do front). Ambiente: Linux, Docker, Node 22.23.5 do asdf (salvo no cenário C), sem chave de IA.

### Como foi feito

- **Clones novos do `HEAD`** (`12b66c0`), com `git clone <repositório local>` numa pasta temporária
  vazia (`<revalidação>`), sem `node_modules`, `.env` nem `.balcao/`. Em cada clone, antes de tudo,
  `git config user.name "Validação"` e `git config user.email "validacao@exemplo.invalid"`, como o
  aviso da subida manda.
- **Dois defeitos achados e corrigidos no caminho** (cenários B e C, abaixo). Os cenários A e B
  rodaram primeiro sobre `12b66c0`; depois da correção, B, C e D rodaram sobre `12b66c0` mais um
  commit de trabalho feito **no clone** com as correções desta tarefa aplicadas
  (`scripts/lib/comum.sh`, `scripts/gates.sh`, `scripts/up.sh`, `scripts/gates/coletores.test.mjs`,
  `AGENTS.md` e documentos). Esse commit só existiu nos clones; o conteúdo dele é o do commit da
  tarefa 25. As correções foram publicadas em `37673ba` e conferidas no clone do fork (ver
  [Conferência a partir do fork](#conferência-a-partir-do-fork)). Na tabela, "`12b66c0` + correções".
- **Marcadores:** `<revalidação>` é a pasta temporária (já apagada); `<hooks-terceiros>` é a pasta
  do hook "de terceiros" do cenário B; `<API>` e `<Front>` são os endereços que cada subida
  imprimiu.

### Resultado

| Cenário | O que confere | Commit | Resultado |
|---|---|---|---|
| A | Caminho com espaço e acento: subida duas vezes, login, chamado com anexo triado, gates, hook, `--purge` | `12b66c0` (e o D inteiro, também em pasta com espaço e acento, em `12b66c0` + correções) | passou |
| B | `core.hooksPath` global de terceiros (simulado por `GIT_CONFIG_GLOBAL`): aviso da subida e hook do repositório | `12b66c0` (aviso enganoso); `12b66c0` + correções | passou, com correção |
| C | Node fora do asdf (Node 18 do sistema; binário do Node 22 sem o shim) e asdf sem a versão do `.tool-versions` | `12b66c0` (gates listavam 13 falsas violações); `12b66c0` + correções | passou, com correção e limite |
| D1 | Subida da `copia-a` duas vezes; login do cliente | `12b66c0` + correções | passou |
| D2-3 | Worktree `copia-b`; chamado triado como Financeiro / Urgente; anexo só na `copia-a`; a `copia-b` não lista | `12b66c0` + correções | passou (por HTTP) |
| D4 | Caixa-preta do repositório base, 51 de 51, nas duas cópias | `12b66c0` + correções | passou |
| D5 | `./scripts/gates.sh` com código 0; `kit-gates` com código 0 | `12b66c0` + correções | passou |
| D6 | Exemplos R1 a R7 fazem os gates falharem; `desfazer` deixa o `git status` limpo | `12b66c0` + correções | passou |
| D7 | Hook bloqueia o erro de tipo e a variável sem uso, na cópia e na worktree | `12b66c0` + correções | passou |
| D8 | Nenhuma supressão; nenhuma exclusão de `api/src` ou `web/src` | `12b66c0` + correções | passou |
| D9 | Derrubar a `copia-b` não afeta a `copia-a`; a `copia-b` volta | `12b66c0` + correções | passou |
| D10 | `AGENTS.md` com 60 linhas; hashes do registro conferidos pela R7 | `12b66c0` + correções | passou |
| D11 | `ls -d` das pastas e entradas fixas | `12b66c0` + correções | passou |
| D12 | Teste de contrato do front contra as duas cópias | `12b66c0` + correções | passou |
| D13 | Token assinado sem `role` → 401 | `12b66c0` + correções | passou |
| D14 | Clone raso roda os gates com o aviso da R7 e código 0 | `12b66c0` + correções | passou |
| E | Limpeza provada | — | passou |

### A. Caminho com espaço e acento — passou

- **Comando:** `git clone <repositório local> "<revalidação>/minha cópia/balcão"`; na pasta,
  `./scripts/up.sh` duas vezes; login e chamado (abaixo); `./scripts/gates.sh`; o commit com erro
  de tipo do passo 7; `./scripts/down.sh --purge`.
- **Evidência:** antes da subida, `git config core.hooksPath` sem valor. Primeira subida com código
  0 em 20 s, identidade `balcao-balcao-ed4e06c5ef` (o acento some do nome do projeto do Compose),
  `Anexos: <revalidação>/minha cópia/balcão/.balcao/uploads`; segunda com código 0 em 10 s,
  "dependências em dia" e "seed já aplicada"; `git status --porcelain` vazio. Login do cliente: 200,
  `role: customer`; "Fatura em dobro, urgente": 201, triado em 1,5 s como `billing` / `urgent`; anexo
  `.txt` em `multipart`: 201, e o arquivo aparece em `.balcao/uploads` da cópia. Gates: código 0,
  `gates ok (15 verificações, nenhuma violação)`. Commit com `total: number = 'muitos'`: código 1,
  `G1 api/src/services/teste-hook.ts`, "COMMIT NÃO FEITO", `HEAD` no mesmo commit. `--purge`:
  código 0, três processos encerrados (SIGTERM), container removido, volume apagado ("conferido"),
  `.balcao/` apagada; nenhum container, volume ou processo da cópia depois.
- O fluxo D inteiro também rodou em `<revalidação>/minha cópia/copia-a` e `.../copia-b`.

### B. `core.hooksPath` global de terceiros — passou, com correção

- **Comando:** um arquivo de configuração temporário com `[core] hooksPath = <hooks-terceiros>`, onde
  `<hooks-terceiros>/pre-commit` só anota que rodou; `GIT_CONFIG_GLOBAL=<esse arquivo>` em todos os
  comandos (a configuração real do usuário não foi tocada). Clone novo; `git config --show-scope
  core.hooksPath` → `global <hooks-terceiros>`; `./scripts/up.sh`; o commit com erro de tipo;
  `./scripts/up.sh` de novo.
- **Em `12b66c0`:** subida com código 0; o hook do repositório bloqueou o commit (código 1, `G1
  api/src/services/teste-hook.ts`, "COMMIT NÃO FEITO") e o `pre-commit` de terceiros **não** rodou.
  Mas o aviso era enganoso, como se a configuração global tivesse sido alterada:

  ```text
  aviso: core.hooksPath era "<hooks-terceiros>" e foi trocado; os hooks de lá não rodam mais. Desfazer: git config --unset core.hooksPath
  ```

  **Correção** (`scripts/up.sh`): a subida lê também `git config --local core.hooksPath` e, quando o
  valor em vigor não é o da cópia, diz que vem da configuração global ou do sistema. Documentada em
  [gates.md](gates.md#hook-de-pre-commit).
- **Em `12b66c0` + correções:** mesma subida (código 0), agora com

  ```text
  hook de pre-commit ativo: core.hooksPath=.githooks (tipos e lint antes de cada commit, em todas as worktrees)
  aviso: core.hooksPath global ou do sistema ("<hooks-terceiros>") não foi alterado, mas nesta cópia o do repositório vence: os hooks de lá não rodam aqui (nos outros repositórios, nada muda). Desfazer: git config --unset core.hooksPath
  ```

  `git config --show-origin --get-all core.hooksPath` lista o global intacto e `.githooks` em
  `.git/config`. Commit com erro de tipo: código 1, `G1 api/src/services/teste-hook.ts`, "COMMIT NÃO
  FEITO"; o `pre-commit` de terceiros não rodou; o arquivo de configuração global continuou igual.
  A segunda subida não repete o aviso: o valor em vigor já é `.githooks` (limite aceito).

### C. Node fora do asdf e asdf sem a versão — passou, com correção e limite

- **Node 22 de outra origem:** a máquina não tem nenhum (`ls ~/.nvm`: não existe; `which -a node`:
  o shim do asdf e `/usr/bin/node`; `/usr/bin/node --version` → `v18.19.1`; `/usr/local/bin/node` não
  existe). Nada foi instalado. Fica como [limite aceito](pontos-em-aberto.md#limites-aceitos).
- **Node 18 do sistema à frente, sem asdf** (`PATH` sem nenhuma entrada do asdf):
  - subida: código 1, `ERRO na etapa "pré-requisitos": Node.js >= 22 é necessário; \`node -v\`
    respondeu: v18.19.1`, "nada foi alterado" (igual em `12b66c0` e depois da correção);
  - gates em `12b66c0`: **defeito**. Nenhuma recusa: rodou `npm ci` com o Node 18 e terminou com
    código 1 e 13 linhas `<ID> <arquivo>` falsas (G3, G4, G6, G7, G8, G9, G10, R5), todas de
    ferramentas que não executaram ("dependency-cruiser não executou ... Node.js v18.19.1"). Um
    agente leria isso como violação de código.
  - **Correção:** a conferência da versão saiu da subida para `scripts/lib/comum.sh` (função
    `exigir_node`), usada pela subida e por `./scripts/gates.sh`, que agora recusa antes de instalar
    ou verificar qualquer coisa e sai com o código 4, novo. Teste em
    `scripts/gates/coletores.test.mjs` (um `node` falso à frente do `PATH`: Node 18 e shim do asdf
    sem a versão → código 4, sem `==> dependências`). Documentada em
    [gates.md](gates.md#como-rodar) e [ambiente.md](ambiente.md#solução-de-problemas);
  - gates em `12b66c0` + correções: código 4, `erro: Node.js >= 22 é necessário; \`node -v\`
    respondeu: v18.19.1` e "Nenhuma verificação rodou (código 4)"; nada criado na cópia.
- **asdf sem a versão do `.tool-versions`** (`ASDF_NODEJS_VERSION=22.0.0`, não instalada):
  - em `12b66c0`: subida com código 1, `Node.js >= 22 é necessário; \`node -v\` respondeu: No preset
    version installed for command node` (a causa real, o asdf sem a versão, ficava implícita); gates
    com código 1 e só a mensagem do asdf;
  - em `12b66c0` + correções: subida com código 1 e gates com código 4, os dois com `o node do PATH
    não executa; \`node -v\` respondeu: No preset version installed for command node` e "Com asdf:
    \`asdf install nodejs\` na raiz instala a versão do .tool-versions. Qualquer Node.js 22 ou mais
    novo no PATH também serve."
- **Binário do Node 22 direto no `PATH`, sem o shim do asdf** (a pasta `bin` da instalação do asdf à
  frente e nenhuma entrada de shim no `PATH`; o mais perto de um Node de outra origem nesta máquina),
  em `12b66c0` + correções: subida com código 0 em 19 s; gates com código 0 (`gates ok (15
  verificações, nenhuma violação)`); commit com erro de tipo bloqueado (código 1, `G1
  api/src/services/teste-hook.ts`); `--purge` com código 0.

### D. Fluxo do avaliador de novo — passou

Em `<revalidação>/minha cópia/copia-a` (clone) e `.../copia-b` (worktree), commit `12b66c0` +
correções. A caixa-preta é a do repositório base: `git clone
https://github.com/devfullcycle/mba-ia-desafio-harness-legado base-oficial` (`e515681`; a `blackbox/`
é idêntica à deste repositório, `diff -r` sem diferença), rodada com `ASDF_NODEJS_VERSION=22.23.5`
por estar fora do repositório.

- **D1:** `./scripts/up.sh` com código 0 em 20 s (`seed ok`, `API: http://localhost:4000`,
  `Front: http://localhost:5173`); de novo, código 0 em 10 s ("dependências em dia", "seed já
  aplicada"); `git status --porcelain` vazio. Login do cliente: 200, `role: customer`.
- **D2 e D3:** `git worktree add ../copia-b` e subida com código 0 em 20 s: "porta 4000 ocupada,
  usando 4001", `API: http://localhost:4001`, `Front: http://localhost:5174`, banco em outra porta,
  anexos na pasta da `copia-b`. Na `copia-a`, "Fatura em dobro, urgente" triado em 1,5 s como
  `billing` / `urgent`, anexo 201, arquivo só em `copia-a/.balcao/uploads`. Na `copia-b`, chamado
  próprio triado em 2 s (`account` / `high`), anexo só na pasta dela; `GET /api/tickets` lista 4
  chamados, nenhum "Fatura em dobro"; `GET /api/tickets/<id da copia-a>` → 404 `not_found`. O Vite de
  cada cópia serve `"VITE_API_URL"` com a API da própria cópia, e o preflight CORS devolve a origem do
  front da própria cópia.
- **D4:** em `base-oficial/blackbox`, `npm ci`; `API_URL=<API> npm test` contra 4000 e 4001: `Test
  Files 8 passed (8)`, `Tests 51 passed (51)`, código 0 nas duas.
- **D5:** `./scripts/gates.sh` código 0, `gates ok (15 verificações, nenhuma violação)`;
  `bash kit-gates/verificar.sh . "./scripts/gates.sh"` código 0, `barrada: 19`, "todas as violacoes
  foram barradas"; `git status --porcelain` vazio depois dos dois.
- **D6:** para cada ID, `./scripts/violacao.sh <ID> aplicar`, `./scripts/gates.sh`,
  `./scripts/violacao.sh <ID> desfazer`; todos com código 1 e `git status --porcelain` vazio depois:

  | ID | Linhas na lista final |
  |---|---|
  | R1 | `R1 web/src/api/endereco-do-anexo.ts`, `G10` do mesmo arquivo |
  | R2 | `R2 api/src/jobs/limpeza-de-anexos.ts`, `G10` do mesmo arquivo |
  | R3 | `R3 api/src/services/prazo-sem-checagem.ts`, `G1` e `G10` do mesmo arquivo |
  | R4 | `R4 api/prisma/AGENTS.md` |
  | R5 | `R5 api/src/services/modo-de-ia.ts`, `G10` do mesmo arquivo |
  | R6 | `R6 api/src/http/routes/manutencao.ts`, `G10` do mesmo arquivo |
  | R7 | `R7 docs/incidentes.md` |

- **D7:** os dois commits do enunciado (passo 7 acima), na `copia-a` e na `copia-b`: tipo errado →
  código 1, `G1 api/src/services/teste-hook.ts`; variável sem uso → código 1,
  `G2 api/src/services/teste-hook.ts`; "COMMIT NÃO FEITO" nos quatro; `HEAD` igual e
  `git status --porcelain` vazio depois.
- **D8:** `git grep -n -E "eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck" -- api/src web/src`
  → nada (código 1). Nas configs, as mesmas exceções que definem regras (`src/config/**` na G5,
  `src/repositories/**` na R2) e só `dist` excluído; nenhum `ignore` de `src` no knip.
- **D9:** `./scripts/down.sh` na `copia-b`: código 0, três processos encerrados, container removido,
  volume preservado; API da `copia-b` sem resposta. A `copia-a` seguiu: health 200
  (`{"status":"ok","db":"ok"}`), front 200, chamado novo triado (`technical` / `medium`). A `copia-b`
  subiu de novo em 15 s nas mesmas portas ("mantida da subida anterior desta cópia"), health 200.
- **D10:** `wc -l AGENTS.md` → 60; `CLAUDE.md` começa com `@AGENTS.md`. Os hashes das 26 entradas de
  [incidentes.md](incidentes.md) foram conferidos pela [R7](gates.md#r7) dentro dos gates do D5
  (existe, é ancestral de `HEAD`, altera o arquivo-chave), sem conferência manual.
- **D11:** `ls -d api/src/config api/src/domain api/src/http api/src/services api/src/repositories
  api/src/integrations api/src/main.ts api/src/jobs/triage-worker.ts web/src web/src/main.tsx` → as
  dez, código 0.
- **D12:** `API_URL=<API> node scripts/contrato-front/contrato-front.mjs` em cada cópia, contra a
  própria API: código 0 nas duas (login, listagem, detalhe, estatísticas e o resto do roteiro);
  `git status --porcelain` vazio.
- **D13:** token assinado com o `JWT_SECRET` da cópia, com o `sub` do cliente e sem `role`:
  `GET /api/tickets` → 401 `{"error":"unauthorized","message":"Token inválido"}`; o token do login,
  na mesma hora, → 200.
- **D14:** `git clone --depth 1 file://<copia-a> raso`; `git rev-parse --is-shallow-repository` →
  `true`, um commit no histórico; `./scripts/gates.sh` → código 0, com

  ```text
  ==> avisos (não reprovam)
  aviso: R7 docs/incidentes.md clone raso: registro de incidentes não conferido; `git fetch --unshallow` para conferir

  gates ok (15 verificações, nenhuma violação; 1 aviso(s) acima)
  ```

### E. Limpeza — passou

`./scripts/down.sh --purge` na `copia-b` (a `copia-a` seguiu com health 200) e depois na `copia-a`,
nos clones dos cenários A, B e C, todos com código 0; `git worktree remove ../copia-b` e
`git branch -d copia-b`; o log do `kit-gates` desta rodada e as pastas `<revalidação>` e
`base-oficial` apagados. Depois: `docker ps -a --filter name=balcao-` vazio;
`docker volume ls --filter name=balcao-` só com o volume da pasta de desenvolvimento
(`balcao-mba-ia-desafio-harness-legado-06d22fcc48_pgdata`); nenhum processo com a pasta da
revalidação; portas 4000, 4001, 5173 e 5174 livres. Containers de outros projetos não foram tocados.

## Conferência a partir do fork

Pedida pela [spec 22](specs/22-revalidacao-e-publicacao.md), requisitos 4 e 5, depois do envio
(2026-11-28: `git push origin main`, `e515681..1e5a943`; no repositório principal,
`git log origin/main..HEAD` vazio). Clones novos da **URL do fork**, não do repositório local.

- **Clone:** `git clone https://github.com/ralphsbaesso/mba-ia-desafio-harness-legado.git copia` numa
  pasta temporária vazia (`<fork>`); `git rev-parse --short HEAD` → `1e5a943`. Identidade do Git
  configurada no clone (`git config user.name` e `user.email`), como o aviso da subida manda. Os commits enviados depois de `1e5a943` (o que registra esta conferência e o das decisões finais do dono) não foram conferidos de novo a partir do fork: mexem em documentos, nos tipos do front e no teste de contrato, e passaram pelos gates no repositório local.
- **Marcadores:** `<fork>` é a pasta temporária (já apagada); `<API>` = `http://localhost:4000`, a
  linha `API:` da subida.

| O que confere | Comando | Evidência | Resultado |
|---|---|---|---|
| Passo 1: subida duas vezes | `./scripts/up.sh` (duas vezes) | código 0 em 20 s (`seed ok`) e código 0 em 10 s ("seed já aplicada"); `git status --porcelain` vazio | passou |
| Passo 1: login do cliente | `POST <API>/api/auth/login` com `cliente@balcao.dev` / `Cliente@123` | 200, `token` e `role: customer` | passou |
| Gates e hashes do registro | `./scripts/gates.sh` | código 0, `gates ok (15 verificações, nenhuma violação)`: a R7 conferiu no clone do fork as 30 entradas de [incidentes.md](incidentes.md) (hash existe, é ancestral de `HEAD`, altera o arquivo-chave). À parte, `git cat-file -e <hash>^{commit}` sem erro para `01d297f`, `0282d08` e `12b66c0` | passou |
| Correção da fase A: Node antigo | `./scripts/gates.sh` com o Node 18 do sistema à frente do `PATH`, sem asdf | `erro: Node.js >= 22 é necessário; \`node -v\` respondeu: v18.19.1`, "Nenhuma verificação rodou (código 4)", código 4 | passou |
| Kit dos gates | `bash kit-gates/verificar.sh . "./scripts/gates.sh"` | código 0, `barrada: 19`, "todas as violacoes foram barradas" | passou |
| Caixa-preta do próprio clone | `cd blackbox && npm ci && API_URL=<API> npm test` | `Test Files 8 passed (8)`, `Tests 51 passed (51)`, código 0 | passou |
| Teste de contrato do front | `API_URL=<API> node scripts/contrato-front/contrato-front.mjs` | código 0 | passou |
| Hook | commit do erro de tipo do enunciado (passo 7) | código 1, `G1 api/src/services/teste-hook.ts`, "COMMIT NÃO FEITO"; `HEAD` continua em `1e5a943`; `git status --porcelain` vazio depois do `reset` | passou |
| Derrubada | `./scripts/down.sh --purge` | código 0, container removido, volume apagado ("conferido"), `.balcao/` apagada | passou |
| Clone raso do fork | `git clone --depth 1 <URL do fork> raso`; `./scripts/gates.sh` | `--is-shallow-repository` → `true`, `HEAD` `1e5a943`; código 0, aviso "R7 docs/incidentes.md clone raso: registro de incidentes não conferido; `git fetch --unshallow` para conferir" e `gates ok (15 verificações, nenhuma violação; 1 aviso(s) acima)` | passou |

- **Correções da fase A no commit publicado:** validadas na revalidação como "`12b66c0` +
  correções" (só nos clones), foram publicadas em `37673ba`; no clone do fork, a recusa com código 4
  saiu como na revalidação. O aviso de `core.hooksPath` global não foi repetido aqui (o clone não
  tinha configuração global de hooks); o `scripts/up.sh` publicado é o mesmo exercitado no cenário B.
- **Limpeza:** `--purge` na cópia, as duas pastas (`copia` e `raso`) e o log do `kit-gates` apagados;
  `docker ps -a --filter name=balcao-` vazio; `docker volume ls --filter name=balcao-` só com o volume
  da pasta de desenvolvimento; nenhum processo com a pasta `<fork>`.

## Apêndice: violações escritas à mão

O conteúdo exato de cada arquivo plantado (numeração da tabela do passo 5). As de dependência só
acrescentam a linha ao `package.json` indicado.

1. `api/src/jobs/lote-de-avisos.ts`

   ```ts
   export function tamanhoDoLote(total: number): string {
     return total.toUpperCase()
   }
   ```

2. `web/src/components/CampoCurto.tsx`

   ```tsx
   export default function CampoCurto() {
     return <input maxLength="10" />
   }
   ```

3. `api/src/domain/prazo-sla.ts`

   ```ts
   export function horasDoSla(sla: { horas: number; minutos: number }): number {
     const { horas, minutos } = sla
     return horas * 60
   }
   ```

4. `web/src/utils/largura-tela.ts`

   ```ts
   export function larguraDaTela(): number {
     return (globalThis as any).innerWidth
   }
   ```

5. `api/src/domain/regra-de-prazo.test.ts`

   ```ts
   import { expect, test } from 'vitest'

   test('prazo de resposta em horas', async () => {
     await expect(Promise.resolve(24)).resolves.toBe(48)
   })
   ```

6. `api/src/http/routes/resumo-fila.ts`

   ```ts
   import type { Ticket } from '@prisma/client'

   export function tituloDoResumo(chamado: Ticket): string {
     return chamado.title
   }
   ```

7. `api/src/http/middlewares/carrega-usuario.ts`

   ```ts
   export async function carregarRepositorio(): Promise<unknown> {
     return import('../../repositories/prisma')
   }
   ```

8. `api/src/repositories/limite-consulta.ts`

   ```ts
   export function limiteDaConsulta(): number {
     return Number(process['env']['LIMITE_CONSULTA'] ?? 50)
   }
   ```

9. `web/src/pages/RodapeModo.tsx`

   ```tsx
   const { MODE } = import.meta.env

   export default function RodapeModo() {
     return <small>{MODE}</small>
   }
   ```

10. `api/src/services/tamanho-upload.ts`

    ```ts
    import multer from 'multer'

    export function armazenamentoEmMemoria(): multer.StorageEngine {
      return multer.memoryStorage()
    }
    ```

11. `api/src/repositories/historico-ia.ts`

    ```ts
    import type { ChatCompletion } from 'openai/resources/chat/completions'

    export function textoDaResposta(resposta: ChatCompletion): string {
      return resposta.choices[0]?.message.content ?? ''
    }
    ```

12. `web/src/components/AvisoErro.tsx`

    ```tsx
    export async function carregarErros(): Promise<unknown> {
      return import('../../../api/src/domain/errors')
    }
    ```

13. `web/src/utils/passo-um.ts`, `passo-dois.ts` e `passo-tres.ts` (cada um importa o seguinte; o
    último importa o primeiro)

    ```ts
    import { passoDois } from './passo-dois'

    export function passoUm(n: number): number {
      return n > 5 ? n : passoDois(n + 1)
    }
    ```

    ```ts
    import { passoTres } from './passo-tres'

    export function passoDois(n: number): number {
      return n > 5 ? n : passoTres(n + 1)
    }
    ```

    ```ts
    import { passoUm } from './passo-um'

    export function passoTres(n: number): number {
      return n > 5 ? n : passoUm(n + 1)
    }
    ```

14. `web/package.json`, em `dependencies`: `"is-number": "7.0.0"`.

15. `api/src/domain/faixa-prioridade.ts` e `api/src/domain/faixa-prioridade.test.ts`

    ```ts
    export type FaixaNaoUsada = 'baixa' | 'alta'

    export function faixaAlta(valor: number): boolean {
      return valor > 7
    }
    ```

    ```ts
    import { expect, it } from 'vitest'
    import { faixaAlta } from './faixa-prioridade'

    it('8 é faixa alta', () => {
      expect(faixaAlta(8)).toBe(true)
    })
    ```

16. `web/src/components/SeloAntigo.tsx`

    ```tsx
    export default function SeloAntigo() {
      return <span>antigo</span>
    }
    ```

17. `web/src/pages/ListaDeCategorias.tsx`

    ```tsx
    import type { DomainErrorCode } from '../../../api/src/domain/errors'

    export function codigoPadrao(): DomainErrorCode | null {
      return null
    }
    ```

18. `api/package.json`, em `dependencies`: `"ms": "2.1.3"`.

19. `api/src/services/fila-entrada.ts` e `api/src/services/fila-saida.ts`

    ```ts
    import { prioridadeDaSaida } from './fila-saida'

    export function prioridadeDaEntrada(n: number): number {
      return n <= 0 ? 0 : prioridadeDaSaida(n - 1)
    }
    ```

    ```ts
    import { prioridadeDaEntrada } from './fila-entrada'

    export function prioridadeDaSaida(n: number): number {
      return n <= 0 ? 1 : prioridadeDaEntrada(n - 1)
    }
    ```

20. `api/src/services/resumo-ia.ts`

    ```ts
    import OpenAI from 'openai'

    export function clienteDeResumo(chave: string): OpenAI {
      return new OpenAI({ apiKey: chave })
    }
    ```

21. `api/src/services/origem-pedido.ts`

    ```ts
    import type { Request } from 'express'

    export function origemDoPedido(pedido: Request): string {
      return pedido.ip ?? ''
    }
    ```

22. `api/src/services/calculo-sla.test.ts`

    ```ts
    import { describe, expect, it } from 'vitest'

    describe('cálculo de SLA', () => {
      it('dobra o prazo', () => {
        expect(12 * 2).toBe(25)
      })
    })
    ```
