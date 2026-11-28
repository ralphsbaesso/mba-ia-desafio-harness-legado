# AGENTS.md

Índice para agentes no Balcão, a central de chamados: API (Express + Prisma) em `api/`, worker de
triagem em `api/src/jobs/`, front (React + Vite) em `web/`. Pede Git, Docker e Node 22 (`.tool-versions`).

## Ambiente da cópia

- Subir banco, API, worker e front: `./scripts/up.sh`. Pode repetir sem derrubar; é também como se
  reinicia depois de mudar código da API ou do worker (rodam sem watch; o front recarrega sozinho).
- No fim, a subida imprime os dados DESTA cópia: `API:`, `Front:`, `Banco:`, `Anexos:` e `Logs:`
  (`.balcao/logs/`, um log por processo). Cada clone ou worktree tem os seus: nunca presuma uma porta.
  Depois da primeira subida, o endereço da API se relê com `node scripts/lib/ambiente.mjs obter API_URL`.
- Derrubar: `./scripts/down.sh` (preserva banco, anexos e portas); `./scripts/down.sh --purge` apaga tudo.
- Contas da seed: `admin@balcao.dev` / `Admin@123`, `agente@balcao.dev` / `Agente@123`, `cliente@balcao.dev` / `Cliente@123`.
- O shell da ferramenta pode ser zsh: glob entre aspas (`--include='*.ts'`); laço, `PIPESTATUS` e `for x in $V` só em `bash -c '...'`.
  Código de saída nunca se mede depois de pipe (`cmd | tail; echo $?` dá o do `tail`): redirecione, `cmd > arq 2>&1; echo $?`.

## Gates

- `./scripts/gates.sh` (rode antes de dizer que terminou): todas as regras de `docs/gates.md`, sem ambiente
  no ar; sai com 0 só sem violação, senão lista `<ID> <arquivo>`. Saída bruta: `.balcao/gates/ultima/`.
- `./scripts/gates.sh --rapido`: só tipos e lint. É o que o hook `.githooks/pre-commit` roda; o hook
  só fica ativo depois da primeira `./scripts/up.sh` da cópia (antes, rode o rápido à mão).
- Barrou com (ex.) `G6 api/src/services/x.ts`? Leia `docs/gates.md#g6` (âncora = ID em minúsculas) e corrija
  o código: nunca suprima, nunca tire arquivo da verificação, nunca afrouxe regra, nunca `--no-verify`.

## Camadas (quem importa quem)

- API: rotas (`api/src/http/`) → `api/src/services/` → `api/src/repositories/` → banco; os tipos e o
  `DomainError` de `api/src/domain/` servem a todos e não importam ninguém.
- Rota nova: um arquivo por recurso em `api/src/http/routes/` (`createXRoutes(deps)`), registrado em
  `api/src/http/app.ts`. Rota não importa repositório nem `@prisma/client`.
- Serviço: `api/src/services/`, teste ao lado (`*.test.ts`); não importa express, multer nem rota.
  Repositório: `api/src/repositories/`; em `api/src/`, `PrismaClient` só nasce em `api/src/repositories/prisma.ts`.
- Ambiente só é lido em `api/src/config/` (`loadConfig`) e, no front, em `web/src/config/`.
- O pacote `openai` só em `api/src/integrations/`, que só a composição importa (o serviço recebe a IA
  como função). `api/src/composition.ts` monta tudo; só `api/src/main.ts` e `api/src/jobs/` a importam.
- Erro de regra de negócio: `DomainError` (`api/src/domain/errors.ts`); status no mapa de `api/src/http/errors.ts`.
- Front: telas em `web/src/pages/`, chamadas HTTP (`fetch`) em `web/src/api/`, endereço da API em
  `web/src/config/`; `web/` nunca importa `api/`.

## Contrato e processo

- O que existe na API não muda (rotas, corpos, status, códigos de erro); acrescentar é permitido e fica
  anotado em `docs/pontos-em-aberto.md`. Exceção só por decisão do dono, registrada lá ("Mudanças de
  comportamento decididas pelo dono"). O contrato é a caixa-preta (`blackbox/`, não se altera); com a cópia
  no ar, worker inclusive: `cd blackbox && npm ci && API_URL=<API> npm test` (`<API>` = linha `API:` da subida).
- Dependência só com `npm ci`; biblioteca nova, só perguntando antes. Não deixe a cópia no ar sem avisar.
- Dúvida ou decisão não prevista: decida, siga e anote em `docs/pontos-em-aberto.md`. Erro seu no
  caminho (comando errado, gate que barrou, documento que enganou) vira entrada em `docs/incidentes.md`,
  com a mudança no harness que impede a repetição e o hash do commit dela.

## Onde está o detalhe

| Documento | Assunto |
|---|---|
| `docs/arquitetura.md` | Onde entra rota, serviço, repositório, integração e variável nova; erros → HTTP |
| `docs/ambiente.md` | Subida, derrubada, isolamento, `.balcao/`, variáveis, caixa-preta, problemas comuns |
| `docs/gates.md` | Cada regra: o que exige, como corrigir, como reproduzir |
| `docs/INDEX.md` | Índice de tudo em `docs/`: specs, tarefas, pendências, linha de base, auditoria |
