# Pontos em aberto

Só o que depende de uma decisão do dono do repositório. Cada item: o que é · por que ficou em aberto ·
**decisão esperada**. Decisões e limites dos gates já implementados estão em [gates.md](gates.md); as
do ambiente, em [ambiente.md](ambiente.md) e nos comentários de `scripts/up.sh`, `scripts/down.sh`,
`scripts/lib/` e `api/src/config/env.ts`; as do código, em [arquitetura.md](arquitetura.md).

## Ambiente

1. **`.balcao/` apagada com a cópia no ar deixa API, worker e front órfãos.** O `down.sh` remove o
   container e diz como achá-los (`ps -o pid,pgid,args -u "$USER" | grep -F "<raiz da cópia>/"`, com a
   barra final para não pegar uma pasta de nome parecido), mas não os encerra, e o volume do banco
   fica (sem `--purge`). · Sem o registro não há como conferir quem é da cópia, e a spec 05 proíbe
   procurar processo por nome ou porta. · **Decisão esperada:** aceitar a limitação, ou guardar o
   registro dos processos fora de `.balcao/`.
2. **Derrubada sem `.balcao/` corre com outra execução: limite aceito pelo dono.** Sem `.balcao/`,
   a derrubada não pega a trava (pegá-la criaria a pasta apagada): uma subida simultânea corre com a
   remoção do container, e dois `down.sh --purge` cruzados deixam uma `.balcao/` vazia; repetir
   resolve. · Raro e fora do uso normal. · **Decisão:** aceito pelo dono como limite. As antigas
   partes (b), sinal entre o `spawn` e a gravação do registro, e (c), zumbi contado como vivo, foram
   tratadas no lançador `scripts/lib/processo.mjs` pela spec 16. Também limite aceito, por não haver
   como tratar: SIGKILL no lançador ou queda da máquina nessa janela deixa o grupo sem registro, e um
   filho que saiu do grupo (`setsid`/`setpgid` próprio) fica fora do alcance de `parar`.
3. **Seed com o admin apagado e as outras contas mantidas** esbarra na unicidade; a subida falha e
   sugere `./scripts/down.sh --purge`. · "Seed já aplicada" é definida pela existência do admin. ·
   **Decisão esperada:** aceitar, ou tornar a seed idempotente por conta.
4. **`JWT_SECRET=dev-secret` é igual em todas as cópias:** um token de uma cópia vale na outra. ·
   Basta para desenvolvimento e mantém o padrão do legado. · **Decisão esperada:** aceitar, ou gerar
   um segredo por cópia na subida.
5. **Bordas da config mantidas como no legado:** `TRIAGE_INTERVAL_MS=0` (laço contínuo) e acima de
   2^31-1 (vira 1 ms) são aceitos; `WEB_ORIGIN` com `*` misturado a outras origens passa, mas o `*`
   não libera nada na lista. · Limitar mudaria o que o legado aceitava. · **Decisão esperada:**
   limitar a faixa e rejeitar `*` misturado, ou manter. (As bordas que mudaram de propósito estão em
   [ambiente.md](ambiente.md#variáveis-de-ambiente), "Regras da leitura".)
6. **`api/.env` opcional só preenche variável ausente.** A subida exporta todas as variáveis da cópia;
   quem lançar um processo por outro caminho e esquecer uma herda o valor de um `api/.env` antigo. ·
   O arquivo foi mantido para uso manual, como no legado. Quem lê `api/.env`: a API
   (`api/src/config/env.ts`) e o vitest de integração (`api/vitest.integration.config.mts`, que faz
   `process.loadEnvFile('.env')` e usa `DATABASE_URL_TEST`); nenhum gate nem script. Remover o suporte
   exige mexer nos dois e em `api/.env.example`. · **Decisão esperada:** manter o suporte a
   `api/.env`, ou removê-lo.
7. **`api/.env.example` sem valores por cópia (tarefa 17).** Mantido (o item "`api/.env` opcional só preenche variável ausente"
   segue em aberto), mas
   reescrito: só para uso manual fora da subida, aponta o `ambiente.mjs executar` (de
   `scripts/lib/ambiente.mjs`) como caminho sem arquivo e deixa vazias as variáveis que mudam por cópia (`DATABASE_URL`,
   `DATABASE_URL_TEST`, `PORT`, `UPLOAD_DIR`, `WEB_ORIGIN`). Com `DATABASE_URL` vazia, a API recusa
   subir ("DATABASE_URL é obrigatória") em vez de cair no banco de outro projeto; com
   `DATABASE_URL_TEST` vazia, o vitest de integração fica sem banco. Os leitores do arquivo estão no
   item "`api/.env` opcional só preenche variável ausente". · **Decisão esperada:** manter assim, ou removê-lo junto com o suporte ao `.env`.

## Gates

1. **`web/vite.config.ts` passa pelo lint, mas não pelo `tsc`, e lê `process.env` com o padrão 5173
   ali mesmo** (fora de `web/src/`, então G5 e R1 não se aplicam). · Pô-lo no `tsc` pede os tipos do
   Node no front; estender a R1 a ele pede tirar o padrão de lá. · **Decisão esperada:** deixar como
   está, ou incluir o arquivo no `tsc` e mover o padrão.
2. **A API tem duas passadas do `tsc`** (a segunda só para os `.d.ts` próprios, porque os tipos do
   vitest não resolvem com `moduleResolution` node10 sem `skipLibCheck`). · Trocar o
   `moduleResolution` permitiria uma passada só, mas muda como o projeto resolve módulos. ·
   **Decisão esperada:** manter as duas passadas, ou trocar o `moduleResolution`.
3. **A [R7](gates.md#r7) avisa, em vez de reprovar, num clone raso.** Com
   `git rev-parse --is-shallow-repository` = `true`, os hashes do [registro de incidentes](incidentes.md)
   não estão todos na cópia; a R7 confere só o formato (linha de commit, tabela, formato do hash) e
   imprime "clone raso: registro de incidentes não conferido; `git fetch --unshallow` para conferir" no
   bloco `==> avisos` dos gates, que saem com 0. Para isso o executor ganhou um canal de aviso do
   coletor (`entrada.avisar`), que não vira violação. · Reprovar um clone raso por uma regra de
   documento barraria quem só quer rodar os gates de código (CI com `--depth 1`, avaliador), sem que o
   código tenha problema; avisar deixa o registro sem conferência nesse clone. · **Decisão esperada:**
   manter o aviso, ou reprovar (violação `R7 docs/incidentes.md` "clone raso") e exigir histórico
   completo.
4. **O exemplo de violação da R7 edita um arquivo versionado.** A spec 09 diz que todo exemplo cria
   arquivo novo e nunca edita arquivo versionado, mas a R7 só lê `docs/incidentes.md`, que já existe:
   não há arquivo novo que a viole. O exemplo é um `.acrescimo` que `./scripts/violacao.sh R7 aplicar`
   põe no fim do registro; o `desfazer` corta exatamente esses bytes, e só se o arquivo ainda termina
   com eles (se foi editado depois, avisa e não mexe). O `git status` volta ao que era, como nos outros.
   · Alternativa seria a R7 ler também outro arquivo só para o exemplo, o que muda a regra por causa do
   exemplo. · **Decisão esperada:** aceitar a exceção, ou trocar o mecanismo do exemplo.

## Validação final

1. **Nenhum teste com navegador real.** Na [validação final](validacao-final.md), os passos "pelo
   front" foram conferidos sem navegador: o módulo de config servido pelo Vite, o preflight CORS com a
   origem do front de cada cópia e o fluxo completo (login, chamado, triagem, anexo em `multipart`)
   pelas mesmas chamadas de `web/src/api/`. Nada disso renderiza as telas, executa o React nem confere
   o `localStorage` ou o texto "Financeiro / prioridade Urgente" na tela. · Um teste de navegador
   (Playwright ou similar) é dependência nova, que só entra perguntando. · **Decisão esperada:** aceitar
   a conferência por HTTP, ou autorizar um teste de ponta a ponta com navegador.
2. **Publicação: os commits locais não foram enviados ao fork.** O avaliador clona o fork público,
   não esta pasta. Em 2026-11-28, antes do commit da tarefa 18: `git status` sem pendência de commit,
   mas "à frente de 'origin/main'"; `git log origin/main..HEAD --oneline` lista todos os commits do
   harness; `git ls-remote origin main` aponta `e515681`, o commit inicial do repositório base. **Até o
   envio, quem clonar o fork recebe só o legado:** nenhum script, gate, hook ou documento deste
   trabalho, e nenhum hash do [registro de incidentes](incidentes.md) existe lá. A validação não faz
   `git push`. · O envio é decisão do dono do repositório. · **Decisão esperada:** enviar com
   `git push origin main`, sem reescrever o histórico (sem rebase, squash nem amend, para os hashes do
   registro continuarem válidos); conferir `git log origin/main..HEAD` vazio; e repetir o passo 1 da
   [validação final](validacao-final.md) a partir da URL do fork.
3. **Não verificado: macOS.** A validação rodou só em Linux. Os scripts dizem ser compatíveis com bash
   3.2 e as ferramentas do macOS, mas nada disso foi executado lá. · Não há macOS disponível. ·
   **Decisão esperada:** aceitar o risco, ou validar a subida, a derrubada e os gates num macOS.
4. **Não verificado: máquina sem asdf.** Toda execução usou o Node 22.23.5 do asdf, com o
   `.tool-versions` da cópia. Não foi testado Node 22 de outra origem (nvm, pacote do sistema), nem o
   asdf sem a versão exata do `.tool-versions` instalada (a falha esperada está em
   [ambiente.md](ambiente.md#solução-de-problemas)). · **Decisão esperada:** aceitar, ou validar com
   outra instalação de Node.
5. **Não verificado: `core.hooksPath` global de terceiros.** A subida grava `core.hooksPath` no
   repositório (que vence o global) e avisa quando troca um valor anterior, mas não foi testada numa
   máquina com `core.hooksPath` global (Husky, ferramentas corporativas). · **Decisão esperada:**
   aceitar, ou testar a subida e o hook com um `core.hooksPath` global configurado.
6. **Não verificado: caminho com espaço ou acento subido de verdade.** A identidade da cópia e os
   scripts tratam o caminho, mas a validação final usou pastas sem espaço nem acento. · **Decisão
   esperada:** aceitar, ou subir e derrubar uma cópia numa pasta como `minha cópia/balcão`.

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

## Correção do legado e suspeitas de bug

Não corrigidas: o comportamento da API está congelado pela caixa-preta. Para cada uma, a **decisão
esperada** é corrigir (aceitando mudar a resposta, com teste novo) ou aceitar.

1. **`AttachmentService.getForDownload` engole qualquer erro da busca do chamado** (inclusive falha de
   banco) e responde 404 "Anexo não encontrado". · Corrigir muda a resposta de erro de infraestrutura.
2. **O multer usa `memoryStorage` sem `limits`:** o arquivo inteiro vai para a memória antes da
   checagem de 5 MB (413). · Um limite no multer mudaria a resposta de envio grande.
3. **Mensagens de validação das bibliotecas saem em inglês** (zod: "Invalid input: expected string,
   received undefined"; multer: "Unexpected file field"). · Traduzir muda o corpo da resposta.
4. **Em `/api/stats`, `untriaged` soma os pendentes e os de triagem `failed`.** · Separar muda o corpo
   da resposta.
5. **O modo `openai` da sugestão e da triagem nunca foi exercitado** (não há chave); o fallback
   `'cliente'` da sugestão só é coberto por teste unitário (apagar o cliente viola a chave
   estrangeira). · Decisão: aceitar, ou testar com uma chave real.
6. **Tipos fracos no front escapam do teste de contrato.** `Stats.byStatus`, `byCategory` e
   `byPriority` (`web/src/api/stats.ts`) são `Record<string, number>`, e `Reply.author.role`
   (`web/src/api/tickets.ts`) é `string`: o [teste de contrato do
   front](ambiente.md#teste-de-contrato-do-front) só confere o tipo dos valores e aceita qualquer
   papel. · Apertá-los (chaves conhecidas, união de literais como em `User.role`) é mudança de tipo
   no front, fora do escopo da tarefa 24. · Decisão: aceitar, ou apertar os tipos.
