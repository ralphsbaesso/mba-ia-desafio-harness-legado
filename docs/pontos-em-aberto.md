# Pontos em aberto

O que ainda depende de uma decisão do dono do repositório ("Pendente de decisão": o que é · por que
ficou em aberto · **decisão esperada**), os limites que ele aceitou ("Limites aceitos", um por linha)
e o que mudou na API ("Acréscimos à API" e "Mudanças de comportamento decididas pelo dono").
Decisões e limites dos gates já implementados estão em [gates.md](gates.md); as do ambiente, em
[ambiente.md](ambiente.md) e nos comentários de `scripts/up.sh`, `scripts/down.sh`, `scripts/lib/` e
`api/src/config/env.ts`; as do código, em [arquitetura.md](arquitetura.md). As verificações de
ponta a ponta estão em [validacao-final.md](validacao-final.md).

## Pendente de decisão

1. **Publicação: os commits locais ainda não foram enviados ao fork.** O avaliador clona o fork
   público, não esta pasta; em 2026-11-28 o fork aponta `e515681`, o commit inicial do repositório
   base. **Até o envio, quem clonar o fork recebe só o legado:** nenhum script, gate, hook ou
   documento deste trabalho, e nenhum hash do [registro de incidentes](incidentes.md) existe lá. ·
   O dono autorizou o envio ([spec 22](specs/22-revalidacao-e-publicacao.md), requisito 3), que é a
   fase B da tarefa 25, depois do commit final e da aprovação do QA. · **Decisão esperada:** nenhuma
   além da já tomada; o item sai quando `git log origin/main..HEAD` estiver vazio e o passo 1 da
   validação tiver sido repetido a partir da URL do fork.
2. **A [R7](gates.md#r7) avisa, em vez de reprovar, num clone raso.** Com
   `git rev-parse --is-shallow-repository` = `true`, os hashes do [registro de incidentes](incidentes.md)
   não estão todos na cópia; a R7 confere só o formato (linha de commit, tabela, formato do hash) e
   imprime "clone raso: registro de incidentes não conferido; `git fetch --unshallow` para conferir" no
   bloco `==> avisos` dos gates, que saem com 0 (conferido na
   [revalidação](validacao-final.md#revalidação-depois-dos-ajustes)). Para isso o executor ganhou um
   canal de aviso do coletor (`entrada.avisar`), que não vira violação. · Reprovar um clone raso por
   uma regra de documento barraria quem só quer rodar os gates de código (CI com `--depth 1`,
   avaliador), sem que o código tenha problema; avisar deixa o registro sem conferência nesse clone.
   · **Decisão esperada:** manter o aviso, ou reprovar (violação `R7 docs/incidentes.md` "clone
   raso") e exigir histórico completo.
3. **O exemplo de violação da R7 edita um arquivo versionado.** A spec 09 diz que todo exemplo cria
   arquivo novo e nunca edita arquivo versionado, mas a R7 só lê `docs/incidentes.md`, que já existe:
   não há arquivo novo que a viole. O exemplo é um `.acrescimo` que `./scripts/violacao.sh R7 aplicar`
   põe no fim do registro; o `desfazer` corta exatamente esses bytes, e só se o arquivo ainda termina
   com eles (se foi editado depois, avisa e não mexe). O `git status` volta ao que era, como nos outros.
   · Alternativa seria a R7 ler também outro arquivo só para o exemplo, o que muda a regra por causa do
   exemplo. · **Decisão esperada:** aceitar a exceção, ou trocar o mecanismo do exemplo.
4. **Tipos fracos no front escapam do teste de contrato.** `Stats.byStatus`, `byCategory` e
   `byPriority` (`web/src/api/stats.ts`) são `Record<string, number>`, e `Reply.author.role`
   (`web/src/api/tickets.ts`) é `string`: o [teste de contrato do
   front](ambiente.md#teste-de-contrato-do-front) só confere o tipo dos valores e aceita qualquer
   papel. · Apertá-los (chaves conhecidas, união de literais como em `User.role`) é mudança de tipo
   no front, fora do escopo da tarefa 24. · **Decisão esperada:** aceitar, ou apertar os tipos.
5. **Duas correções feitas na revalidação (tarefa 25).** A revalidação achou dois defeitos nos
   scripts e os corrigiu, decidindo a forma sem consulta prévia:
   - `./scripts/gates.sh` com Node antigo (18, o do sistema) ou com o shim do asdf sem a versão
     instalada instalava as dependências e listava 13 "violações" (vitest, knip e dependency-cruiser
     quebrando); agora recusa antes de tudo, com o que `node -v` respondeu, e sai com o **código 4**,
     novo (`scripts/lib/comum.sh`, função `exigir_node`, usada também pela subida; teste em
     `scripts/gates/coletores.test.mjs`);
   - com `core.hooksPath` global, a subida dizia que o valor "foi trocado", como se a configuração
     global tivesse sido alterada; agora diz que o global não foi alterado e que só nesta cópia o do
     repositório vence (`scripts/up.sh`).
   Os dois cenários que o dono pediu para validar deixaram limites: com `core.hooksPath` global, o
   hook do repositório vence nesta cópia e o aviso sai só na primeira subida (nas seguintes o valor em
   vigor já é `.githooks`); e um Node 22 de outra origem (nvm, pacote do sistema) não pôde ser
   verificado, porque a máquina só tem o Node 18 do sistema além do asdf (verificados: o binário do
   Node 22 direto no `PATH`, sem o shim, e a recusa com Node 18 e com o asdf sem a versão). Detalhe na
   [revalidação](validacao-final.md#revalidação-depois-dos-ajustes).
   · **Decisão esperada:** aceitar as duas correções e os dois limites como estão, ou pedir outra
   forma (outro código de saída, outra mensagem, validar com outro Node).

## Limites aceitos

Decididos pelo dono; cada linha: data · limite · onde está o detalhe.

| Data | Limite aceito | Detalhe |
|---|---|---|
| 2026-11-28 | `.balcao/` apagada com a cópia no ar deixa API, worker e front órfãos: o `down.sh` remove o container e diz como achá-los (`ps -o pid,pgid,args -u "$USER" \| grep -F "<raiz da cópia>/"`), mas não os encerra (sem o registro não há como saber quem é da cópia; procurar por nome ou porta é proibido) | [ambiente.md](ambiente.md#solução-de-problemas) |
| 2026-11-28 | Derrubada sem `.balcao/` corre com outra execução (corrida "a"): uma subida simultânea corre com a remoção do container, e dois `--purge` cruzados deixam uma `.balcao/` vazia (repetir resolve); SIGKILL no lançador ou queda da máquina entre o `spawn` e o registro, e filho que saiu do grupo, ficam fora do alcance de `parar` | comentários de `scripts/down.sh` e `scripts/lib/processo.mjs` |
| 2026-11-28 | Seed com o admin apagado e as outras contas mantidas esbarra na unicidade: a subida falha e sugere `./scripts/down.sh --purge` ("seed já aplicada" = admin existe) | [ambiente.md](ambiente.md#solução-de-problemas) |
| 2026-11-28 | `JWT_SECRET=dev-secret` igual em todas as cópias: um token de uma cópia vale na outra (padrão do legado, basta para desenvolvimento) | [ambiente.md](ambiente.md#isolamento-por-cópia) |
| 2026-11-28 | Bordas da config como no legado: `TRIAGE_INTERVAL_MS=0` (laço contínuo) e acima de 2^31-1 (vira 1 ms) aceitos; `WEB_ORIGIN` com `*` misturado a outras origens passa, mas o `*` não libera nada na lista | [ambiente.md](ambiente.md#variáveis-de-ambiente) |
| 2026-11-28 | `api/.env` opcional mantido: só preenche variável ausente; lido pela API (`api/src/config/env.ts`) e pelo vitest de integração (`api/vitest.integration.config.mts`), por nenhum gate nem script | [ambiente.md](ambiente.md#variáveis-de-ambiente) |
| 2026-11-28 | `api/.env.example` mantido, só para uso manual, com vazias as variáveis que mudam por cópia (`DATABASE_URL` vazia: a API recusa subir em vez de cair no banco de outro projeto) | o próprio `api/.env.example` |
| 2026-11-28 | `web/vite.config.ts` passa pelo lint, mas não pelo `tsc`, e lê `process.env` com o padrão 5173 ali mesmo (fora de `web/src/`: G5 e R1 não se aplicam) | [ambiente.md](ambiente.md#variáveis-de-ambiente) |
| 2026-11-28 | Duas passadas do `tsc` na API (a segunda só para os `.d.ts` próprios: os tipos do vitest não resolvem com `moduleResolution` node10 sem `skipLibCheck`) | [gates.md](gates.md#g1) |
| 2026-11-28 | Passos "pelo front" conferidos por HTTP, sem navegador real (config servida pelo Vite, preflight CORS e o fluxo pelas chamadas de `web/src/api/`); nada renderiza as telas | [validacao-final.md](validacao-final.md#como-foi-feito) |
| 2026-11-28 | macOS não verificado: tudo rodou em Linux; os scripts se dizem compatíveis com bash 3.2 e as ferramentas do macOS | [ambiente.md](ambiente.md#pré-requisitos) |
| 2026-11-28 | Modo `openai` da sugestão e da triagem nunca exercitado (não há chave); o fallback `'cliente'` da sugestão só tem teste unitário | [arquitetura.md](arquitetura.md) |
| 2026-11-28 | Legado mantido: `AttachmentService.getForDownload` engole qualquer erro da busca do chamado (inclusive falha de banco) e responde 404 "Anexo não encontrado" | `api/src/services/attachment-service.ts` |
| 2026-11-28 | Legado mantido: o multer usa `memoryStorage` sem `limits`; o arquivo inteiro vai para a memória antes da checagem de 5 MB (413) | `api/src/http/routes/tickets.ts` |
| 2026-11-28 | Legado mantido: mensagens de validação das bibliotecas em inglês (zod: "Invalid input: expected string, received undefined"; multer: "Unexpected file field") | — |
| 2026-11-28 | Legado mantido: em `/api/stats`, `untriaged` soma os pendentes e os de triagem `failed` | — |

## Acréscimos à API

Rotas, campos ou códigos de erro novos (o que existe não muda; a caixa-preta não cobre o que foi
acrescentado). Cada item: o que foi acrescentado · por quê · como foi testado.

1. **Código de erro de domínio `db_unavailable` (503).** Entrou em `DomainErrorCode`
   (`api/src/domain/errors.ts`) e no mapa de `api/src/http/errors.ts`; `GET /api/health` com o banco
   fora passou a lançar `DomainError('db_unavailable', 'Banco de dados não responde')` pelo
   `asyncHandler` em vez de responder à mão. Mudança interna: status (503) e corpo
   (`{ "error": "db_unavailable", "message": "Banco de dados não responde" }`) idênticos aos de antes.
   · A [R6](gates.md#r6) (spec 18) proíbe resposta de erro montada na rota. · Teste em
   `api/src/http/routes/health.test.ts` (app real, 200 e 503 com o corpo exato; a caixa-preta só cobre
   o 200) e o caso novo em `api/src/http/errors.test.ts`.

## Mudanças de comportamento decididas pelo dono

Exceções conscientes à regra "o que existe na API não muda": o dono decidiu corrigir, aceitando a
resposta nova. Cada item: data · o que mudou · custo e limite aceitos · como foi testado.

1. **`requireAuth` confere as claims e o usuário do token** (2026-11-28; spec
   [20](specs/20-autenticacao-claims-e-usuario.md), tarefa 23). Eram as suspeitas "O token de um
   usuário apagado continua aceito por `requireAuth`" e "`requireAuth` não confere o formato das
   claims do JWT".
   - O que mudou (só nos casos de erro; todos com `401 { "error": "unauthorized", "message": "Token inválido" }`,
     a resposta que já existia para token inválido):
     - token assinado com o segredo, mas sem `sub` (ou `sub` vazio, ou não string), sem `role` ou com
       `role` fora de `customer`/`agent`/`admin`: antes passava; agora 401;
     - token de usuário apagado nas rotas autenticadas: antes 500 `internal_error` (abrir chamado,
       chave estrangeira) ou 200 vazio (listar); agora 401;
     - `GET /api/auth/me` com usuário apagado: status e código iguais (401 `unauthorized`), mas a
       mensagem passa de "Usuário não encontrado" para "Token inválido" (quem responde agora é o
       `requireAuth`, antes da rota).
   - Nenhum outro status, corpo ou código mudou; a caixa-preta segue com 51 de 51.
   - Falha de banco na conferência não vira 401: vai por `next(err)` ao tratador central (500
     `internal_error`, erro no log da API), e o processo segue de pé.
   - Custo aceito: uma consulta ao banco (`findById` do usuário) por requisição autenticada.
   - Limite aceito: o papel continua vindo do token; um papel alterado no banco só vale no próximo
     login (não há rota que altere papel). A conferência só olha se o usuário existe.
   - Como: `createAuth(jwtSecret, userExists)`, com `userExists` = `AuthService.userExists`, injetada
     pela composição (ver [arquitetura.md](arquitetura.md#autenticação)).
   - Teste: `api/src/http/middlewares/auth.test.ts`, pelo app do Express: sem `sub`, `sub` vazio, sem
     `role`, `role` desconhecido e usuário apagado (em `/api/tickets` e `/api/auth/me`) → 401 "Token
     inválido"; consulta que rejeita → 500 `internal_error` e o mesmo servidor responde 200 em
     seguida; token válido de usuário existente → segue para a rota. `AuthService.userExists` em
     `api/src/services/auth-service.test.ts`.
