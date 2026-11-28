# Spec 09 — Regras próprias (R1 a R5)

## Objetivo

Proteger, com gates, cinco coisas descobertas no Balcão que as dez invariantes não cobrem. Cada regra tem motivação documentada e um exemplo de violação versionado que, aplicado, faz `./scripts/gates.sh` falhar.

## Regras

| ID | Regra | Motivação |
|---|---|---|
| R1 | Nenhum endereço fixo fora da config: em `api/src/` (fora de `api/src/config/`) e em `web/src/` (fora de `web/src/config/`) não aparece literal com `localhost`, `127.0.0.1`, `0.0.0.0` ou caminho absoluto de `/tmp`. | O legado tinha `http://localhost:5173` no CORS, `http://localhost:4000` em três arquivos do front e `/tmp/balcao/uploads` no serviço de anexos. Foi isso que impedia duas cópias de subir juntas; G5 não pega, porque não há `process.env` envolvido. |
| R2 | Em `api/src/`, `PrismaClient` só é instanciado em `api/src/repositories/`. (`api/prisma/seed.ts` e `api/test/` ficam fora, de propósito: são entradas de linha de comando e de teste, não código da aplicação.) | O worker criava o próprio `PrismaClient`, com a URL lida direto do ambiente, por fora da camada de dados e da config. Cada cliente novo abre outro pool de conexões e escapa das regras de camada. |
| R3 | Nenhum comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) em `api/src/` e `web/src/`. | Os gates acendem o código inteiro e a saída mais barata para um agente é silenciar a regra. A entrega proíbe supressão; o gate torna a proibição mecânica. |
| R4 | Todo `AGENTS.md` do repositório (o da raiz e qualquer outro em subpasta, como `api/AGENTS.md`) tem no máximo 60 linhas e só cita caminho que existe. O da raiz é obrigatório. | A documentação para agentes do legado mentia (comando inexistente, pastas erradas). O índice só vale se continuar curto e verdadeiro. |
| R5 | Fronteiras da composição, valendo para qualquer arquivo de `api/src/`: `integrations/` só é importada pela composição; a fábrica do cliente Prisma (`repositories/prisma`) só é importada pela composição, por `repositories/` e pelos testes de integração; `express` e `multer` só são importados em `http/`; a composição não importa `http/` nem `jobs/`; só `main.ts` e `jobs/` importam a composição. | A correção do legado criou um ponto de composição fora de `http/` e passou a injetar as integrações nos serviços. É o único lugar que junta repositórios concretos, serviços e integrações, e nenhuma das dez invariantes vigia essa fronteira: sem regra, vira o destino natural de atalhos (regra de negócio na composição, serviço importando a integração direto, um segundo arquivo de montagem com outro nome). A regra descreve quem pode importar o quê, e não um arquivo específico. |

## Requisitos

1. As cinco regras rodam dentro de `./scripts/gates.sh`, com o formato da spec 06: `R1 <arquivo>`, `R2 <arquivo>`, `R3 <arquivo>`, `R4 <caminho do AGENTS.md>`, `R5 <arquivo>`. Cada uma tem identificador próprio na ferramenta (spec 06, requisito 10).
2. R1 e R2 valem também para arquivos de teste e para strings em template literal. R1 não acusa comentários.
3. R3 acusa as diretivas em qualquer forma de comentário (linha ou bloco, com ou sem regra nomeada). Como a própria diretiva desligaria o lint, R3 não depende de a regra de lint estar ativa naquele arquivo (ex.: busca textual ou `reportUnusedDisableDirectives` + `noInlineConfig`).
3a. R4 confere também `npm run <script>` contra os `scripts` dos `package.json` do repositório (foi um comando inexistente desses que motivou a regra) e a pasta de `cd <pasta>`.
4. R4 é determinística: o mesmo commit dá o mesmo resultado com ou sem ambiente no ar e com ou sem `node_modules`.
   - **Quais arquivos:** os de nome exato `AGENTS.md` listados por `git ls-files --cached --others --exclude-standard` (rastreados e novos ainda não adicionados, respeitando o `.gitignore`, que já cobre `node_modules/` e `.balcao/`), fora de `kit-gates/` e `blackbox/`. O mesmo critério de listagem vale para a busca da R3.
   - **O que é caminho citado:** trecho entre crases, depois de retirados o `./` inicial e os argumentos de um comando, que contenha `/` ou termine numa extensão de arquivo conhecida (`.md`, `.sh`, `.ts`, `.tsx`, `.mjs`, `.js`, `.json`, `.yml`, `.prisma`, `.css`, `.html`). O caminho é resolvido a partir da raiz do repositório e tem de existir no checkout.
   - **O que fica fora:** trecho com placeholder entre `<` e `>`, URL, glob (`*`, `{`), identificador de código (`process.env`, `import.meta.env`: `.env` não é extensão da lista), nome de pacote com escopo (`@prisma/client`), e estado gerado em tempo de execução (prefixos `.balcao/` e `node_modules/`). A lista fica no próprio verificador, com o motivo de cada item.
4a. Esta spec entrega um `AGENTS.md` inicial na raiz, curto e verdadeiro (subir, derrubar, gates), para a R4 nascer passando. A versão completa é da spec 12.
5. **Exemplos de violação versionados** em `gates/violacoes/`, um por regra, no mesmo formato do `kit-gates/violacoes/` (pasta com `manifesto` e `arquivos/...*.modelo`), de modo que `bash kit-gates/verificar.sh` não os leia por engano e nenhuma ferramenta os analise.
6. Um script versionado, `./scripts/violacao.sh <R1|R2|R3|R4|R5> aplicar|desfazer`, planta e remove o exemplo, copiando os `*.modelo` para o destino. Todos os exemplos criam **arquivo novo** (o da R4 é um `AGENTS.md` de subpasta que cita um caminho inexistente), nunca editam arquivo versionado. `aplicar` recusa rodar se o arquivo de destino já existir; `desfazer` remove só o que o exemplo criou e deixa o `git status` como estava.
7. `docs/gates.md` descreve cada regra (G1 a G10 e R1 a R5): invariante, motivação, ferramenta, arquivo de configuração e como reproduzir a violação.

## Critérios de aceite

- Para cada regra, `./scripts/violacao.sh <ID> aplicar && ./scripts/gates.sh` termina com código diferente de zero e uma linha `<ID> <arquivo>` na lista final; depois de `desfazer`, o `git status` está limpo.
- Uma variação de cada exemplo (outro arquivo, outra forma de escrever) também é barrada.
- Um `AGENTS.md` novo, não adicionado ao Git, numa subpasta, citando caminho inexistente, é acusado; um `AGENTS.md` de 100 linhas dentro de `node_modules/` não muda o resultado; o `AGENTS.md` da raiz pode citar `process.env`, `import.meta.env` e `api/src/**/*.test.ts` sem ser acusado.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh"` termina com código 0: linha de base passando (inclusive R1 a R4) e G1 a G10 `barrada`.
- `./scripts/gates.sh` dá o mesmo resultado antes da subida, com a cópia no ar e depois de `./scripts/down.sh --purge`.
