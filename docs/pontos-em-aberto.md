# Pontos em aberto

Só o que depende de uma decisão do dono do repositório. Cada item: o que é · por que ficou em aberto ·
**decisão esperada**. Decisões e limites dos gates já implementados estão em [gates.md](gates.md); as
do ambiente, nos comentários de `scripts/up.sh`, `scripts/down.sh`, `scripts/lib/` e
`api/src/config/env.ts`.

## Ambiente

1. **`.balcao/` apagada com a cópia no ar deixa API, worker e front órfãos.** O `down.sh` remove o
   container e diz como achá-los (`ps -o pid,pgid,args -u "$USER" | grep -F "<raiz da cópia>"`), mas
   não os encerra, e o volume do banco fica (sem `--purge`). · Sem o registro não há como conferir
   quem é da cópia, e a spec 05 proíbe procurar processo por nome ou porta. · **Decisão esperada:**
   aceitar a limitação, ou guardar o registro dos processos fora de `.balcao/`.
2. **Sem `.balcao/`, a derrubada não pega a trava.** Uma subida que comece no mesmo instante corre com
   a remoção do container; dois `down.sh --purge` cruzados deixam uma `.balcao/` vazia. · Pegar a
   trava criaria a pasta que o usuário apagou. Repetir o comando resolve. · **Decisão esperada:**
   aceitar.
3. **Processo sem registro se um sinal chegar entre o `spawn` e a gravação do registro** (milissegundos,
   em `scripts/lib/processo.mjs iniciar`). · Fechar a janela pede mudar o lançador. · **Decisão
   esperada:** aceitar, ou fazer o lançador ignorar SIGINT até gravar.
4. **Processo zumbi conta como grupo vivo.** Sem init que recolha órfãos (container sem `--init`), o
   encerramento esgota o prazo, manda SIGKILL e falha. · Só acontece fora do uso normal (máquina com
   init). · **Decisão esperada:** aceitar, ou tratar zumbi como morto.
5. **Seed com o admin apagado e as outras contas mantidas** esbarra na unicidade; a subida falha e
   sugere `./scripts/down.sh --purge`. · "Seed já aplicada" é definida pela existência do admin. ·
   **Decisão esperada:** aceitar, ou tornar a seed idempotente por conta.
6. **`JWT_SECRET=dev-secret` é igual em todas as cópias:** um token de uma cópia vale na outra. ·
   Basta para desenvolvimento e mantém o padrão do legado. · **Decisão esperada:** aceitar, ou gerar
   um segredo por cópia na subida.
7. **Bordas da config mantidas como no legado:** `TRIAGE_INTERVAL_MS=0` (laço contínuo) e acima de
   2^31-1 (vira 1 ms) são aceitos; `WEB_ORIGIN` com `*` misturado a outras origens passa, mas o `*`
   não libera nada na lista. · Limitar mudaria o que o legado aceitava. · **Decisão esperada:**
   limitar a faixa e rejeitar `*` misturado, ou manter.
8. **Bordas da config que mudaram de propósito** (o legado quebrava de forma pior): valor vazio ou só
   de espaços conta como ausente e usa o padrão (inclusive `JWT_SECRET="  "`, que vira `dev-secret`);
   `PORT` e `TRIAGE_INTERVAL_MS` não numéricos falham na subida dizendo o valor; `UPLOAD_DIR` relativo
   é resolvido a partir do diretório do processo; cada item de `WEB_ORIGIN` tem de ser uma origem
   exata; só o valor exato `openai` em `AI_MODE` liga a OpenAI. · São mudanças de comportamento na
   leitura do ambiente, não na API. · **Decisão esperada:** confirmar, ou reverter alguma.
9. **`api/.env` opcional só preenche variável ausente.** A subida exporta todas as variáveis da cópia;
   quem lançar um processo por outro caminho e esquecer uma herda o valor de um `api/.env` antigo. ·
   O arquivo foi mantido para uso manual, como no legado. · **Decisão esperada:** manter o suporte a
   `api/.env`, ou removê-lo.
10. **O README legado e o `api/.env.example` ainda descrevem o passo a passo antigo** (`localhost:5432`,
    três terminais). · O README é de outra tarefa. · **Decisão esperada:** nenhuma; corrigir na
    tarefa 17 (README), que também precisa trazer o aviso da spec 11 (item 5a): `core.hooksPath`
    substitui `.git/hooks` em todas as worktrees, e desfaz-se com `git config --unset core.hooksPath`
    (hoje o aviso está em `docs/gates.md`, seção "Hook de pre-commit").

## Gates

1. **`web/vite.config.ts` passa pelo lint, mas não pelo `tsc`, e lê `process.env` com o padrão 5173
   ali mesmo** (fora de `web/src/`, então G5 e R1 não se aplicam). · Pô-lo no `tsc` pede os tipos do
   Node no front; estender a R1 a ele pede tirar o padrão de lá. · **Decisão esperada:** deixar como
   está, ou incluir o arquivo no `tsc` e mover o padrão.
2. **A API tem duas passadas do `tsc`** (a segunda só para os `.d.ts` próprios, porque os tipos do
   vitest não resolvem com `moduleResolution` node10 sem `skipLibCheck`). · Trocar o
   `moduleResolution` permitiria uma passada só, mas muda como o projeto resolve módulos. ·
   **Decisão esperada:** manter as duas passadas, ou trocar o `moduleResolution`.
3. **Erro de borda em rota:** sem `HttpError`, uma rota sinaliza erro lançando `DomainError`; um
   `res.status(>= 400)` solto faria o formato `{error, message}` divergir. · Nenhuma rota faz isso
   hoje, e não há regra. · **Decisão esperada:** criar uma regra própria, ou só documentar na
   arquitetura.

## Correção do legado e suspeitas de bug

Não corrigidas: o comportamento da API está congelado pela caixa-preta. Para cada uma, a **decisão
esperada** é corrigir (aceitando mudar a resposta, com teste novo) ou aceitar.

1. **`AttachmentService.getForDownload` engole qualquer erro da busca do chamado** (inclusive falha de
   banco) e responde 404 "Anexo não encontrado". · Corrigir muda a resposta de erro de infraestrutura.
2. **O multer usa `memoryStorage` sem `limits`:** o arquivo inteiro vai para a memória antes da
   checagem de 5 MB (413). · Um limite no multer mudaria a resposta de envio grande.
3. **Mensagens de validação das bibliotecas saem em inglês** (zod: "Invalid input: expected string,
   received undefined"; multer: "Unexpected file field"). · Traduzir muda o corpo da resposta.
4. **O token de um usuário apagado continua aceito por `requireAuth`** (só o `/me` confere): abrir
   chamado responde 500 `internal_error` (chave estrangeira), listar responde 200 vazio. · Conferir o
   usuário em toda rota muda status e custa uma consulta por requisição.
5. **`requireAuth` não confere o formato das claims do JWT:** token válido sem `sub`/`role` passa
   (`claims.sub as string`). · Validar muda a resposta para token forjado com o segredo padrão.
6. **Em `/api/stats`, `untriaged` soma os pendentes e os de triagem `failed`.** · Separar muda o corpo
   da resposta.
7. **Os tipos do contrato HTTP no front** (`web/src/api/tickets.ts`) podem divergir da API, e nenhum
   teste de contrato pega isso. · Exigiria tipos compartilhados (G8 proíbe importar de `api/`) ou um
   teste de contrato. · Decisão: aceitar o risco ou criar o teste.
8. **O modo `openai` da sugestão e da triagem nunca foi exercitado** (não há chave); o fallback
   `'cliente'` da sugestão só é coberto por teste unitário (apagar o cliente viola a chave
   estrangeira). · Decisão: aceitar, ou testar com uma chave real.

## Material para `docs/arquitetura.md`

Este arquivo ainda não existe: ele vai ser criado na próxima etapa da documentação (tarefa 15). Aqui
fica o que ele precisa contar, sobre a correção do legado, já implementado.

- **Erros:** um padrão só, `DomainError(code, message)` em `api/src/domain/errors.ts`, com `code` na
  união `DomainErrorCode` (inclusive `unauthorized` e `forbidden`); o mapa código → status em
  `api/src/http/errors.ts` é `Record<DomainErrorCode, number>`, então código novo sem status não
  compila. `HttpError` não existe mais; os erros de protocolo (JSON inválido, Multer, 401 de token,
  403 de papel, 404 de rota) são respostas diretas. O `errorHandler` recebe `Error & { type?: string }`.
- **Composição:** `api/src/composition.ts` monta cliente Prisma, repositórios e serviços
  (`createApiServices`, `createTriageService`); cada processo cria o seu cliente por
  `createPrismaClient` (log `warn`+`error` em development, `error` fora; o do worker sem opção, como
  era). A configuração de IA é montada num ponto só (`aiSettings`). `createApp(deps)` recebe serviços,
  `webOrigins` e `jwtSecret`; cada rota é `createXRoutes(deps)`; `createAuth(jwtSecret)` devolve
  `requireAuth` e `signToken`. A R5 vigia essa fronteira.
- **Serviços:** a validação de register/login mora no `AuthService` (recebe `unknown`, mesma ordem e
  mensagens); a sugestão recusa cliente com `forbidden` antes de buscar o chamado e chama o gerador
  injetado (um só prompt, o da integração; o valor devolvido pode ser `null`); anexo: tipo
  `UploadedFile` adaptado por `toUploadedFile` na rota, ordem 404 → 422 → 413 → 415; estatísticas com
  os três `groupBy` em paralelo; saúde por `HealthRepository`; o worker roda `TriageService.runOnce()`
  em lotes de 10 com o classificador injetado; `formatTicketRef` em `domain/ticket.ts` (desfez o
  ciclo); `TicketService.getDetails` lança `Error` se o chamado sumir entre a checagem e a leitura.
- **Tipos:** `req.user` por augmentation em `api/src/http/express.d.ts` (`user: CurrentUser`, não
  opcional, lido só atrás de `requireAuth`); no front, `errorMessage(err)` em `web/src/api/client.ts`
  devolve `err.message` ou `''`.
- **Testes de integração** (`api/test/integration/helpers.ts`) montam o próprio cliente e os
  repositórios (os singletons saíram).
- **Erro de borda em rota:** veja o item 3 de Gates.
