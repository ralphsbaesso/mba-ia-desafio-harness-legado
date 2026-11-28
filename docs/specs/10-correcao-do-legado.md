# Spec 10 — Correção do legado guiada pelos gates

## Objetivo

Fazer o código passar nos gates G1 a G10 corrigindo as violações de verdade, sem mudar o comportamento da API nem do front. As regras próprias (spec 09) entram depois e encontram o código já corrigido: o que elas vão exigir (R1, R2 e R3) também é tratado aqui.

## Método

A saída de `./scripts/gates.sh` é a lista de trabalho. Nenhuma regra é afrouxada para o código passar. A correção é feita em etapas, cada uma uma tarefa com o seu commit, e cada etapa termina com os testes unitários e a suíte `blackbox/` passando contra a cópia no ar, para que uma regressão seja atribuída ao passo que a causou:

1. **Erros de domínio** (G6): serviços sem `http/`, `express` e `multer`.
2. **Composição** (G4, R2): rotas sem repositório nem Prisma; worker sem cliente próprio.
3. **Integração de IA e ciclo** (G7, G9).
4. **Tipos, lint e código morto** (G1, G2, G10), API e front.

## Requisitos por regra

1. **G4 — rotas sem banco.** `api/src/http/` não importa `@prisma/client` nem `repositories/`. As rotas `health` e `stats` deixam de usar o `prisma` direto: a consulta vai para um repositório e a regra para um serviço. As rotas param de instanciar repositórios; os serviços chegam prontos de um ponto de composição fora de `http/` (ex.: `api/src/composition.ts`), usado por `main.ts` e pelo worker. As rotas e o app viram fábricas que recebem os serviços (ex.: `createApp(deps)`); a composição não importa `http/`, quem monta o app é `main.ts`. `requireAuth` e `signToken` deixam de ler o segredo na importação. `GET /api/auth/me` usa um serviço em vez do `userRepository`.
2. **G6 — serviços sem HTTP.** `api/src/services/` não importa `express`, `multer` nem `http/`. Os serviços lançam erros de domínio (classe própria, fora de `http/`, com código e mensagem); a camada HTTP traduz para status e corpo. `AttachmentService.upload` recebe o usuário, o id do chamado e o arquivo **opcional** (nome, tipo, tamanho, conteúdo), não o `Request`: a checagem de arquivo ausente continua dentro do serviço, depois da busca do chamado, para o 404 de chamado inexistente continuar saindo antes do 422 de arquivo ausente. Os erros que o `auth-service` já tem (`EmailTakenError`, `InvalidCredentialsError`) seguem o mesmo estilo dos novos erros de domínio, em vez de um terceiro padrão. O mapa de código de erro para status é tipado de forma que um código novo sem status não compile.
3. **Tradução de erros sem regressão.** Cada erro continua saindo com o mesmo status, o mesmo `error` e a mesma `message` de hoje (ex.: 422 `validation_error`, 413 `file_too_large`, 415 `unsupported_type`, 404 `not_found`, 403 `forbidden`, 409 `invalid_transition`, 401 `unauthorized`). A ordem das validações é preservada, porque ela decide qual erro sai quando há mais de um problema.
4. **G7 — `openai` só em integrações.** A sugestão de resposta da rota `suggest-reply` passa a usar `integrations/ai-client`. No modo fake, o texto devolvido é exatamente o de hoje. No modo `openai`, fica um único texto de prompt (o da integração).
5. **G5 e R1 — config.** Já tratadas pela spec 02; aqui só se confirma que nada sobrou e se completa a injeção (serviços e integrações recebendo valores por parâmetro, sem importar `config/`).
6. **R2 — um só `PrismaClient`.** O worker usa a camada de repositórios (ou um serviço de triagem) em vez de criar o próprio cliente. Continua um processo separado, com o mesmo intervalo, o mesmo lote de 10 chamados por rodada e as mesmas transições (`pending` → `done` ou `failed`).
7. **G9 — sem ciclo.** O ciclo `ticket-service` ↔ `notification-service` é desfeito (ex.: movendo `formatTicketRef` para um módulo que os dois importam).
8. **G1 e G2 — tipos e lint.** Os `any` explícitos são trocados por tipos reais (`req.user` tipado por extensão de tipo do Express ou por request tipado; linhas do Prisma por tipos de domínio). Variáveis e imports sem uso saem. Nada de supressão. Os testes que hoje importam `HttpError` de `http/` passam a usar o erro de domínio.
9. **G10 — código morto.** Arquivos, exports e dependências sem uso são removidos (ex.: `api/src/utils/legacy-sla.ts`, se nada o usa; dependências que o knip acusar). Remoção de dependência atualiza o `package-lock.json`.
10. **G3 — testes.** Os testes unitários existentes são adaptados às novas assinaturas e continuam cobrindo as mesmas regras. Podem ser acrescentados testes para o que foi extraído.
11. **Front.** As correções de `web/` seguem o mesmo critério: sem `any`, sem código morto, sem mudança visual ou de fluxo.

## Fora de escopo

Corrigir bugs de comportamento, mesmo óbvios: o Balcão responde como responde hoje. Qualquer suspeita de bug é anotada em `docs/pontos-em-aberto.md`.

## Critérios de aceite

- `./scripts/gates.sh` termina com código 0 na `main` (G1 a G10; as regras próprias ainda não existem neste ponto).
- `bash kit-gates/verificar.sh . "./scripts/gates.sh"` termina com código 0 (linha de base passando e todas as violações `barrada`).
- `grep` por `PrismaClient(`, `localhost` e `/tmp` em `api/src` e `web/src` só encontra `api/src/repositories/` (o primeiro) e as pastas de config (os outros).
- A suíte `blackbox/` mantém a linha de base contra a cópia no ar.
- `git grep -n -E "eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck" -- api/src web/src` não encontra nada.
- As pastas e entradas fixas continuam no lugar; o fluxo pelo front (login, abrir chamado, triagem, anexo, resposta, estatísticas) funciona.
