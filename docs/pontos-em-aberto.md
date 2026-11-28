# Pontos em aberto

O que ainda depende de uma decisão do dono do repositório ("Pendente de decisão": o que é · por que
ficou em aberto · **decisão esperada**), os limites que ele aceitou ("Limites aceitos", um por linha)
e o que mudou na API ("Acréscimos à API" e "Mudanças de comportamento decididas pelo dono").
Decisões e limites dos gates já implementados estão em [gates.md](gates.md); as do ambiente, em
[ambiente.md](ambiente.md) e nos comentários de `scripts/up.sh`, `scripts/down.sh`, `scripts/lib/` e
`api/src/config/env.ts`; as do código, em [arquitetura.md](arquitetura.md). As verificações de
ponta a ponta estão em [validacao-final.md](validacao-final.md).

## Pendente de decisão

Nenhuma pendência em 2026-11-28: o dono decidiu os itens que estavam aqui (os limites foram para a
tabela abaixo; as correções da revalidação foram aceitas como estão; os tipos do front foram apertados).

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
| 2026-11-28 | A R7 avisa, em vez de reprovar, num clone raso (`git rev-parse --is-shallow-repository` = `true`): confere só o formato do registro, e o aviso sai no bloco `==> avisos` dos gates, que saem com 0 | [gates.md](gates.md#r7) |
| 2026-11-28 | O exemplo de violação da R7 edita arquivo versionado (exceção à spec 09): acrescenta ao fim de `docs/incidentes.md`, e o `desfazer` corta exatamente esses bytes | [gates.md](gates.md#exemplos) |
| 2026-11-28 | Com `core.hooksPath` global, o hook do repositório vence nesta cópia (os hooks globais não rodam aqui) e o aviso sai só na primeira subida | [gates.md](gates.md#hook-de-pre-commit) |
| 2026-11-28 | Node 22 de outra origem (nvm, pacote do sistema) não verificado: a máquina da revalidação só tinha o do asdf e o Node 18 do sistema | [validacao-final.md](validacao-final.md#revalidação-depois-dos-ajustes) |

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
