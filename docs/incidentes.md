# Registro de incidentes

Erros reais cometidos pelos agentes durante este trabalho (o agente que implementava cada tarefa,
o orquestrador que distribuía as tarefas e as revisões) e a mudança no harness que barra ou evita a
repetição. "Tarefa NN" é a de `docs/tasks/done/NN-*.md`. Cada entrada traz **O que aconteceu** (quem
errou, o sintoma e como foi percebido), **Mudança no harness** (o arquivo e o trecho que impede a
repetição) e **Commit** (o hash e o arquivo-chave, que `git show --stat <hash>` lista). Quando o erro
foi pego por um gate que já existia, a mudança é esse gate e o commit é o que o criou: ali o harness
funcionou, não mudou.

**Regra para o futuro:** todo erro novo de agente vira uma entrada aqui, com a mudança no harness e o
hash do commit dela. A entrada é escrita num commit posterior ao da mudança, porque um commit não pode
citar o próprio hash. O histórico citado não é reescrito (sem rebase, squash nem amend). Erro sem
mudança no harness não entra como incidente fechado: vai para a última seção. A regra
[R7](gates.md#r7) confere este arquivo a cada `./scripts/gates.sh`: toda entrada `### I-NN` tem a linha
**Commit** e uma linha na tabela com o mesmo hash e o mesmo arquivo (e toda linha da tabela tem
entrada), e o hash existe, é ancestral de `HEAD` e altera o arquivo-chave. Ela não confere que a
mudança seja a descrita; num clone raso, avisa e confere só o formato. O modelo abaixo, em bloco de
código, não é lido.

Tipo: **barreira nova** (gate, guarda, teste ou correção de script criada por causa do erro), **gate
preexistente** (o gate já existia e pegou o erro) ou **só aviso** (documento, sem nada que barre).

| ID | Título | Categoria | Commit | Arquivo-chave | Tipo |
|---|---|---|---|---|---|
| I-01 | Falha do `ps` lida como processo morto | dado/sessão | `0282d08` | `scripts/lib/processo.mjs` | barreira nova |
| I-02 | `--purge` agindo na raiz Git de outro clone | dado/sessão | `da53319` | `scripts/lib/comum.sh` | barreira nova |
| I-03 | `--purge` sem aviso e resumo dizendo "apagada" | dado/sessão | `da53319` | `scripts/down.sh` | barreira nova |
| I-04 | "Derrubar" sugerindo `down -v` | dado/sessão | `da53319` | `scripts/up.sh` | barreira nova |
| I-05 | Processo órfão em Ctrl-C | dado/sessão | `4aac6ab` | `scripts/up.sh` | barreira nova |
| I-06 | Hook sem bit de execução | gate que escapa | `5e60eaf` | `scripts/up.sh` | barreira nova |
| I-07 | Busca de órfãos casando por prefixo | dado/sessão | `a7bd072` | `scripts/down.sh` | barreira nova |
| I-08 | Escapes de G1/G2 por comentário, `.d.ts`, pasta com ponto | gate que escapa | `27a8b3e` | `api/eslint.config.mjs` | barreira nova |
| I-09 | Arquivo de teste todo pulado passando em G3 | gate que escapa | `27a8b3e` | `scripts/gates/vitest.mjs` | barreira nova |
| I-10 | `exclude` do depcruise apagando pacotes do grafo | gate que escapa | `13de6c1` | `api/.dependency-cruiser.cjs` | barreira nova |
| I-11 | G6 escapando por `extends Express.*`; G5 acusando `declare global` | gate que escapa / gate falso | `13de6c1` | `scripts/gates/plugin-eslint.mjs` | barreira nova |
| I-12 | Tag `@public` escondendo export do knip | gate que escapa | `a7a723e` | `scripts/gates/plugin-eslint.mjs` | barreira nova |
| I-13 | Teste da config do knip como lista negra | gate que escapa | `a7a723e` | `scripts/gates/coletores.test.mjs` | barreira nova |
| I-14 | Coletor pendurado derrubando os gates | gate quebrado | `86417c7` | `scripts/gates/executar.mjs` | barreira nova |
| I-15 | R5 presa ao nome do arquivo; R4 sem `npm run` | gate que escapa | `86417c7` | `api/.dependency-cruiser.cjs` | barreira nova |
| I-16 | Guarda de cobertura muda com `GIT_DIR` herdado | gate que escapa | `5e60eaf` | `scripts/gates/comum.mjs` | barreira nova |
| I-17 | Testes de integração quebrados, avisados pelo G1 | código do agente | `27a8b3e` | `scripts/gates/verificacoes.mjs` | gate preexistente |
| I-18 | Export de tipo sem uso, acusado pelo G10 | código do agente | `a7a723e` | `scripts/gates/knip.mjs` | gate preexistente |
| I-19 | Primeira versão do `AGENTS.md` barrada pela R4 | documento | `86417c7` | `scripts/gates/agents-md.mjs` | gate preexistente |
| I-20 | Dois revisores plantando na mesma cópia (tarefa 06) | processo | `27a8b3e` | `scripts/gates.sh` | barreira nova |
| I-21 | Dois revisores escrevendo na mesma cópia (tarefa 13) | processo | `86417c7` | `docs/gates.md` | só aviso |
| I-22 | Teste do hook em clone sem identidade do Git | gate que escapa | `1a5e60d` | `scripts/up.sh` | barreira nova (avisa, não impede) |
| I-23 | Comando de bash executado no zsh da ferramenta | processo | `c81de9e` | `AGENTS.md` | só aviso |
| I-24 | Sinal na janela spawn→registro e líder zumbi "vivo" | dado/sessão | `01d297f` | `scripts/lib/processo.mjs` | barreira nova |
| I-25 | R6 acusando o `Response` global do fetch | gate falso | `dd8efb2` | `scripts/gates/plugin-eslint.mjs` | barreira nova |
| I-26 | R7 com `####`, cerca sem fechar e aviso sem rastro | gate falso / gate que escapa | `b76b20d` | `scripts/gates/incidentes.mjs` | barreira nova |
| I-27 | Teste de contrato do front com host qualquer, JWT no disco e listagem vazia | dado/sessão / gate que escapa | `12b66c0` | `scripts/contrato-front/contrato-front.mjs` | barreira nova |
| I-28 | Gates sem conferir o Node, listando violações falsas | gate falso | `37673ba` | `scripts/gates.sh` | barreira nova |
| I-29 | Aviso de `core.hooksPath` global dizendo "foi trocado" | documento | `37673ba` | `scripts/up.sh` | barreira nova (mensagem, sem teste) |
| I-30 | Código de saída medido depois de pipe, apesar do aviso da I-23 | processo | `37673ba` | `AGENTS.md` | só aviso |
| I-31 | Asserção que burla o tipo em teste (`as never`, `as unknown as`) | gate que escapa | `1e12b1a` | `scripts/gates/plugin-eslint.mjs` | barreira nova |

## Modelo de entrada

```markdown
### I-NN · <título curto>

- **O que aconteceu:** <quem errou (o agente da tarefa NN, ou o orquestrador)>, <o erro e o sintoma>.
  <Como foi percebido: gate, hook, teste, revisão de QA, verificação manual>.
- **Mudança no harness:** `<arquivo>`: <o trecho que barra ou evita a repetição>. <Tipo: barreira
  nova, gate preexistente ou só aviso>.
- **Commit:** `<hash>` · `<arquivo-chave, listado por git show --stat <hash>>`
```

## Ambiente

### I-01 · Falha do `ps` lida como "processo não existe"

- **O que aconteceu:** o agente da tarefa 03 fez `horarioDeInicio` tratar qualquer falha do `ps` como
  PID inexistente; assim, `parar` classificava um processo vivo como alheio e apagava o registro,
  deixando-o órfão. Pego pela revisão de QA (S-01/A-01).
- **Mudança no harness:** `scripts/lib/processo.mjs`: só `ps` com saída 1 e nada impresso significa
  "não existe"; qualquer outra falha lança erro ("Falha do próprio ps é erro"). O teste
  `scripts/lib/processo.test.mjs` ("registro sem horário de início, ou com ps falhando, não vira
  \"alheio\" e é mantido") barra a volta do comportamento.
- **Commit:** `0282d08` · `scripts/lib/processo.mjs`

### I-02 · `--purge` agindo na raiz Git de outro clone

- **O que aconteceu:** o agente da tarefa 05 deixou `down.sh` e `up.sh` aceitarem qualquer raiz que o
  Git devolvesse: numa cópia sem `.git` próprio dentro de outro clone, `down.sh --purge` apagaria o
  banco do clone de fora. Pego pela revisão de QA (A-01).
- **Mudança no harness:** `scripts/lib/comum.sh`: "A raiz do Git tem de ser a pasta pai de scripts/";
  se a raiz encontrada for outra, os scripts param com erro antes de agir.
- **Commit:** `da53319` · `scripts/lib/comum.sh`

### I-03 · `--purge` sem aviso prévio e resumo dizendo "apagada"

- **O que aconteceu:** o agente da tarefa 05 fez o `--purge` apagar sem avisar antes, e o resumo dizia
  "apagada" mesmo quando o `rmdir` da pasta de estado falhava. Pego pela revisão de QA.
- **Mudança no harness:** `scripts/down.sh`: antes de apagar, avisa "ATENÇÃO: --purge apaga de forma
  IRREVERSÍVEL: <volume>; <pasta de estado>"; só diz "apagada" se o `rmdir` deu certo (senão, "esvaziada,
  mas não removida"), e confere o volume depois do `down -v` (estado `sobrou` vira saída 1).
- **Commit:** `da53319` · `scripts/down.sh`

### I-04 · "Derrubar" sugerindo `down -v`

- **O que aconteceu:** o resumo do `up.sh` escrito pelo agente da tarefa 04 sugeria, sob "Derrubar",
  `docker compose ... down -v`, que apaga o banco. Pego pela revisão de QA (U-01).
- **Mudança no harness:** `scripts/up.sh`: o resumo passa a dizer "Derrubar: ./scripts/down.sh
  (preserva banco e anexos; --purge apaga tudo)". O `down -v` só aparece na mensagem de subida
  interrompida, sob "Só se quiser recomeçar do zero, isto apaga o banco desta cópia". No commit da
  tarefa 04 (`4aac6ab`) a linha já apontava para `./scripts/down.sh`, que só passou a existir, com a
  descrição atual da linha, no commit citado.
- **Commit:** `da53319` · `scripts/up.sh`

### I-05 · Processo órfão em Ctrl-C

- **O que aconteceu:** o agente da tarefa 04 fez a limpeza do Ctrl-C parar só o que estava em
  `$INICIADOS`; um processo lançado na janela do `--aguardar` ficava órfão. Pego pela revisão de QA
  (S-01/A-01).
- **Mudança no harness:** `scripts/up.sh`: o `trap` de saída (`ao_sair`) chama
  `processo.mjs parar --todos`, que encerra tudo o que está registrado da cópia, não só uma lista local.
- **Commit:** `4aac6ab` · `scripts/up.sh`

### I-06 · Hook sem bit de execução e a subida dizendo "hook ativo"

- **O que aconteceu:** na tarefa 14, o agente não tratou o hook sem bit de execução, que o Git ignora em
  silêncio, enquanto `up.sh` anunciava o hook como ativo. Pego por plantio do revisor de QA (A-01).
- **Mudança no harness:** `scripts/up.sh`: confere o bit de `.githooks/pre-commit`, repõe com
  `chmod +x` e avisa, e falha ("sem ele o Git ignora o hook") se não conseguir.
- **Commit:** `5e60eaf` · `scripts/up.sh`

### I-07 · Busca de processos órfãos casando por prefixo

- **O que aconteceu:** o comando para achar processos de uma cópia sem `.balcao/`
  (`ps ... | grep -F "<raiz>"`) casa por prefixo: procurar `/x/balcao` lista também `/x/balcao-feature`,
  e o `kill` do grupo atingiria outra cópia. O agente da tarefa 15 o escreveu assim, e o mesmo comando
  estava na mensagem do `down.sh` desde a tarefa 05; notado na tarefa 15.
- **Mudança no harness:** `scripts/down.sh`: a mensagem passa a ser `grep -F "$RAIZ/"`, com a linha "a
  barra final evita pegar pastas de nome parecido"; `docs/ambiente.md` (seção "Solução de problemas")
  dá o comando com `"<raiz>/"` e explica a barra final.
- **Commit:** `a7bd072` · `scripts/down.sh`

### I-22 · Teste do hook em clone sem identidade do Git (tarefa 18)

- **O que aconteceu:** o agente da validação final (tarefa 18) rodou o passo 7 do avaliador num clone
  novo sem `user.name`/`user.email` (a identidade estava só no `.git/config` da pasta de
  desenvolvimento). Os dois `git commit` saíram com código 128, "Author identity unknown", **antes** de o
  Git chamar o hook; o agente tomou esse primeiro resultado como o teste do hook até ler o log. O
  harness não avisava: num clone assim, o bloqueio de tipos e lint nunca aparece. Percebido lendo o log
  do commit; confirmado depois pela revisão de QA (adversário).
- **Mudança no harness:** `scripts/up.sh`, etapa "hook do Git": `git var GIT_AUTHOR_IDENT` e
  `git var GIT_COMMITTER_IDENT` (que resolvem a identidade como o commit) e, se falharem, o aviso "o Git
  desta cópia não tem identidade (user.name e user.email); sem ela, git commit para [...] antes de
  rodar o hook", com os dois `git config` para configurar, repetido como `Aviso:` no resumo final. Barreira nova do tipo aviso: avisa, não impede; a subida continua com código 0 e o
  commit sem identidade continua parando antes do hook. Documentado em `README.md`, `docs/gates.md` e
  `docs/ambiente.md`.
- **Commit:** `1a5e60d` · `scripts/up.sh`

### I-24 · Sinal na janela spawn→registro e líder zumbi contado como vivo (tarefa 19)

- **O que aconteceu:** o agente da tarefa 19 entregou primeiro um lançador que fechava a janela entre o
  `spawn` e a gravação do registro só para SIGINT e SIGTERM, e que tratava zumbi só na conferência do
  grupo. A revisão de QA mostrou que SIGHUP abria a mesma janela (processo no ar sem registro) e que um
  líder zumbi continuava "vivo" em `estaVivo`, com a subida recusando por "já está no ar". Corrigido
  antes do commit.
- **Mudança no harness:** `scripts/lib/processo.mjs`: `SINAIS_ADIADOS` (SIGINT, SIGTERM, SIGHUP,
  SIGQUIT) adiados até o registro estar gravado; `ehZumbi` usado no estado do líder (zumbi conta como
  "morto") e na conferência do grupo (grupo só de zumbis conta como encerrado).
  `scripts/lib/processo.test.mjs`: testes parametrizados pelos quatro sinais (na janela, antes do
  `spawn`, sem tratador sobrando) e de líder zumbi ("estaVivo dá false; iniciar não recusa com 'já
  está no ar'"), inclusive com um zumbi real. Barreira nova.
- **Commit:** `01d297f` · `scripts/lib/processo.mjs`

## Gates

### I-08 · Escapes de G1 e G2 por comentário, `.d.ts` e pasta com ponto

- **O que aconteceu:** os gates da primeira versão do agente da tarefa 06 deixavam passar
  `eslint-disable` (G2), `@ts-nocheck`/`@ts-ignore` (G1), erro de tipo em `.d.ts` (por `skipLibCheck`)
  e arquivo em pasta iniciada por ponto. Passavam no kit do repositório; caíram nas cerca de 60
  variações plantadas pelo revisor de QA.
- **Mudança no harness:** `api/eslint.config.mjs` e `web/eslint.config.mjs`:
  `linterOptions: { noInlineConfig: true }`; `scripts/gates/regras-eslint.mjs`: `ban-ts-comment` mapeado
  para `G1`; `api/tsconfig.dts.json`: segunda passada com `skipLibCheck: false` para `.d.ts`, `.d.mts` e
  `.d.cts`; `api/tsconfig.json`: `include` com `src/**/.*`; `scripts/gates/comum.mjs`: `foraDaAnalise`,
  a guarda de cobertura (arquivo de `src` que a ferramenta não analisou vira violação).
- **Commit:** `27a8b3e` · `api/eslint.config.mjs`

### I-09 · Arquivo de teste inteiro pulado passando em G3

- **O que aconteceu:** na segunda rodada da tarefa 06, o agente tratou "não falhou" como "passou": um
  arquivo de teste com tudo pulado (`describe.skip` com `describe.only`) passava em G3. Pego por plantio
  do revisor de QA.
- **Mudança no harness:** `scripts/gates/vitest.mjs`: arquivo em que nenhum teste rodou vira violação
  ("nenhum teste executado neste arquivo (todos pulados ou todo)"); fixture
  `scripts/gates/fixtures/vitest-pulados.json`.
- **Commit:** `27a8b3e` · `scripts/gates/vitest.mjs`

### I-10 · `exclude` do depcruise apagando pacotes do grafo

- **O que aconteceu:** o agente da tarefa 07 pôs `node_modules` no `exclude` do dependency-cruiser, o que
  tirou express, openai e prisma do grafo sem erro nenhum: o G7 do legado sumia. O próprio agente
  percebeu listando as dependências.
- **Mudança no harness:** `api/.dependency-cruiser.cjs`: `doNotFollow: { path: 'node_modules' }` (o
  pacote continua no grafo, só não é percorrido) e `exclude` só com `^dist/`;
  `scripts/gates/coletores.test.mjs`: teste com a fixture do legado ("depcruise: legado da API acusa
  rota com repositório/Prisma, serviço com http/express, openai na rota e o ciclo").
- **Commit:** `13de6c1` · `api/.dependency-cruiser.cjs`

### I-11 · G6 escapando por `extends Express.*`; G5 acusando `declare global`

- **O que aconteceu:** na tarefa 07, a regra extra do G6 (namespace global `Express`) feita pelo agente só
  olhava `TSQualifiedName`, e `extends`/`implements Express.*` escapava (pego por dois revisores); e o G5
  acusava `declare global {}`, falso positivo que travaria a tipagem de `req.user` (pego pelo QA).
- **Mudança no harness:** `scripts/gates/plugin-eslint.mjs` (regras de G5 e G6) e
  `scripts/gates/plugin-eslint.test.mjs`: casos `extends Express.Request`, `implements Express.Request`,
  `extends Express.Multer.File` acusados, e o teste "G5: `declare global { ... }` não é uso de global".
- **Commit:** `13de6c1` · `scripts/gates/plugin-eslint.mjs`

### I-12 · Tag `@public` escondendo export sem uso do knip

- **O que aconteceu:** o agente da tarefa 08 não sabia que o knip ignora export anotado com `@public`,
  `@beta` ou `@alias`: bastava um comentário para escapar de G10. O revisor de QA achou lendo o código
  do knip.
- **Mudança no harness:** `scripts/gates/plugin-eslint.mjs`: regra `g10-sem-tag-que-esconde-export`, que
  acusa a tag em qualquer comentário; `scripts/gates/regras-eslint.mjs` a mapeia para `G10`.
- **Commit:** `a7a723e` · `scripts/gates/plugin-eslint.mjs`

### I-13 · Teste da configuração do knip como lista negra

- **O que aconteceu:** o teste da configuração do knip escrito pelo agente da tarefa 08 só proibia
  chaves conhecidas: `include`, `tags` ou `maxIssues` novos passariam, e a chave `knip` do
  `package.json`, mesclada pelo knip, também. Registrado na tarefa 08 (a nota não diz se pelo agente ou
  pela revisão).
- **Mudança no harness:** `scripts/gates/coletores.test.mjs`: lista branca ("qualquer chave nova
  (include, tags, maxIssues, ignore*, rules...) quebra aqui") das chaves de `api/knip.jsonc` e
  `web/knip.jsonc`, e conferência de que só o `knip.jsonc` é configuração.
- **Commit:** `a7a723e` · `scripts/gates/coletores.test.mjs`

### I-14 · Coletor pendurado derrubando os gates sem lista

- **O que aconteceu:** os coletores novos do agente da tarefa 13 importavam `listarFontes` de
  `executar.mjs` (módulo principal, com `await` no topo); o import ficou pendurado e `gates.sh` saiu com
  código 13 ("unsettled top-level await"), sem lista de violações. O agente percebeu pela saída.
- **Mudança no harness:** `scripts/gates/comum.mjs`: `listarFontes` passa a morar ali; e, pedido pelo QA,
  `scripts/gates/executar.mjs`: `PRAZO_COLETOR` e `comPrazo`, que transformam coletor sem resposta em
  violação da verificação ("import pendurado ou circular?") em vez de matar a execução.
- **Commit:** `86417c7` · `scripts/gates/executar.mjs`

### I-15 · R5 presa ao nome do arquivo e R4 sem conferir `npm run`

- **O que aconteceu:** na tarefa 13, o agente escreveu a R5 para "o arquivo `composition.ts`", e não para
  a fronteira: uma montagem em `wiring.ts` ou `composition2.ts` escapava (pego por plantio do revisor de
  QA). Na mesma tarefa, a R4 não conferia `npm run <script>`, justamente a mentira do `CLAUDE.md` legado
  que motivou a regra.
- **Mudança no harness:** `api/.dependency-cruiser.cjs`: as regras `r5-*` valem para todo arquivo do
  projeto, com a composição definida por `COMPOSICAO` (arquivo ou pasta `src/composition`);
  `scripts/gates/agents-md.mjs`: confere o script de `npm run <nome>` e `npm test` nos `package.json`.
- **Commit:** `86417c7` · `api/.dependency-cruiser.cjs`

### I-16 · Guarda de cobertura muda com `GIT_DIR` herdado

- **O que aconteceu:** na tarefa 14, o agente descobriu, ao sondar o ambiente do hook, que a guarda de
  cobertura (`listarFontes`) ficava muda com `GIT_DIR`/`GIT_WORK_TREE` herdados: listava 0 arquivos em
  vez de 57 e os gates saíam "ok". `identidade.mjs` limpava as variáveis; a guarda, não.
- **Mudança no harness:** `scripts/lib/identidade.mjs`: `ambienteSemGit()` centralizado;
  `scripts/gates/comum.mjs`: `listarFontes` roda o Git com `env: ambienteSemGit()`;
  `scripts/gates/coletores.test.mjs`: teste "guarda: ignora GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE
  herdados".
- **Commit:** `5e60eaf` · `scripts/gates/comum.mjs`

### I-25 · R6 acusando o `Response` global do fetch (tarefa 21)

- **O que aconteceu:** o agente da tarefa 21 escreveu a primeira versão da R6 tratando qualquer
  parâmetro anotado `Response` como a resposta do Express; ela acusava o `Response` global do fetch
  usado em teste de rota (falso positivo que o revisor de QA reproduziu num clone). A mesma revisão
  apontou ramos de defesa que a spec não pedia. Corrigido antes do commit.
- **Mudança no harness:** `scripts/gates/plugin-eslint.mjs`: o parâmetro só conta quando o tipo vem
  do express (`tiposResponse`, do `import { Response [as R] } from 'express'`; `modulosExpress`, para
  `<ns>.Response` de import do express e `Express.Response`); o comentário da regra diz "o `Response`
  global do fetch não conta". `scripts/gates/plugin-eslint.test.mjs`: caso "o `Response` global do
  fetch (sem import do express)" que não pode ser acusado, ao lado dos que têm de ser. Barreira nova.
- **Commit:** `dd8efb2` · `scripts/gates/plugin-eslint.mjs`

### I-26 · R7 com subtítulo `####`, cerca sem fechar e aviso sem rastro (tarefa 22)

- **O que aconteceu:** o agente da tarefa 22 escreveu a primeira versão da R7 com três falhas,
  apontadas pela revisão de QA: um subtítulo `####` dentro de uma entrada dava falso positivo; uma
  cerca de código sem fechar escondia o resto do arquivo sem achado; o aviso de clone raso não deixava
  rastro na pasta da execução. Corrigido antes do commit.
- **Mudança no harness:** `scripts/gates/incidentes.mjs`: a entrada vai até o próximo título de nível
  1 a 3 ("subtítulo `####` dentro dela não a encerra"), e cerca aberta até o fim do arquivo vira o
  achado "cerca de código sem fechar (o resto do arquivo não foi lido)". `scripts/gates/executar.mjs`:
  os avisos dos coletores vão para `avisos.txt` na pasta da execução, além do bloco `==> avisos`.
  Testes em `scripts/gates/regras-proprias.test.mjs` (`####`, cerca sem fechar, clone raso) e
  `scripts/gates/coletores.test.mjs` (aviso de coletor não vira violação). Barreira nova.
- **Commit:** `b76b20d` · `scripts/gates/incidentes.mjs`

### I-27 · Teste de contrato do front com host qualquer, JWT no disco e listagem vazia (tarefa 24)

- **O que aconteceu:** o agente da tarefa 24 escreveu a primeira versão do teste de contrato do front
  com três falhas, apontadas pela revisão de QA: aceitava qualquer `API_URL`, enviando as senhas da seed
  e criando dados em qualquer host; gravava o JWT do login no arquivo gerado; e passava com a listagem
  de chamados vazia (um array vazio cabe em qualquer `X[]` e não confere o tipo do item). Corrigido
  antes do commit.
- **Mudança no harness:** `scripts/contrato-front/contrato-front.mjs`: `HOSTS_LOCAIS` (localhost,
  127.0.0.1, [::1]), e host de fora é erro de uso ("só roda contra a cópia local"); `redirect: 'error'`
  nas chamadas; o token do login vira `MARCADOR_DO_TOKEN` antes de ir para o disco; listagem sem item é
  erro ("Array vazio cabe em qualquer `X[]`"). `scripts/contrato-front/contrato-front.test.mjs`: testes
  de host que não é local, de redirecionamento não seguido, de que o token não chega ao texto gerado e
  de listagem vazia como erro. Barreira nova.
- **Commit:** `12b66c0` · `scripts/contrato-front/contrato-front.mjs`

### I-28 · Gates sem conferir o Node, listando violações falsas (tarefa 25)

- **O que aconteceu:** erro do harness das tarefas anteriores: a subida conferia a versão do Node, os
  gates não. Com o Node 18 do sistema à frente no `PATH`, ou com o shim do asdf sem a versão instalada,
  `./scripts/gates.sh` instalava dependências e listava 13 linhas `<ID> <arquivo>` falsas, de
  ferramentas que nem executaram. Achado pelo agente da tarefa 25 na revalidação, ao testar o Node fora
  do asdf (cenário C de `docs/validacao-final.md`).
- **Mudança no harness:** `scripts/lib/comum.sh`: `exigir_node` (Node.js 22 ou mais novo no `PATH`,
  com a mensagem do que achou: `node` ausente, que não executa ou de outra versão), chamada pelo
  `scripts/gates.sh` e pelo `scripts/up.sh`. Os gates recusam logo depois de entrar na cópia, antes de
  qualquer `npm ci`, com código 4 e "Nenhuma verificação rodou (código 4)".
  `scripts/gates/coletores.test.mjs`: dois testes com um `node` falso à frente do `PATH` (Node 18 e
  shim do asdf sem a versão), que exigem código 4 e nenhum bloco de dependências, gates ou violações.
  Barreira nova.
- **Commit:** `37673ba` · `scripts/gates.sh`

## Correção do legado

### I-17 · Testes de integração quebrados, avisados pelo G1

- **O que aconteceu:** ao tirar os singletons dos repositórios, o agente da tarefa 10 ia deixar os
  testes de integração (`api/test/integration/`) quebrados. O `npm test` (só unitários) não pegaria; o
  G1 acusou, e o agente corrigiu `helpers.ts` e os testes.
- **Mudança no harness:** nenhuma nova: o gate G1, que já existia quando o erro ocorreu, funcionou.
  `scripts/gates/verificacoes.mjs`: a verificação `tsc-api` roda o `tsc` com `api/tsconfig.json`, cujo
  `include` tem `test` (já estava no legado, mas nada o rodava antes do gate).
- **Commit:** `27a8b3e` · `scripts/gates/verificacoes.mjs`

### I-18 · Export de tipo sem uso, acusado pelo G10

- **O que aconteceu:** o agente da tarefa 12 criou `export type TicketDetails` sem uso fora do arquivo;
  `tsc` e testes passavam. O G10 acusou na primeira rodada, e o export saiu (hoje é um `type` local de
  `api/src/repositories/ticket-repository.ts`).
- **Mudança no harness:** nenhuma nova: o gate G10, que já existia quando o erro ocorreu, funcionou.
  `scripts/gates/knip.mjs`: a categoria `types` ("tipo exportado sem uso") vira `G10 <arquivo>`;
  `api/knip.jsonc`: `"ignoreExportsUsedInFile": false` (export usado só no próprio arquivo continua sem
  uso).
- **Commit:** `a7a723e` · `scripts/gates/knip.mjs`

## Documentação

### I-19 · Primeira versão do `AGENTS.md` barrada pela R4

- **O que aconteceu:** a R4 barrou a primeira versão do `AGENTS.md` escrita pelo agente da tarefa 15:
  68 linhas, citando pastas soltas (`http/`, `services/`) que não existem a partir da raiz.
- **Mudança no harness:** nenhuma nova: a R4, que já existia quando o erro ocorreu, funcionou.
  `scripts/gates/agents-md.mjs`: `MAX_LINHAS = 60` e a conferência de que todo caminho citado existe no
  repositório.
- **Commit:** `86417c7` · `scripts/gates/agents-md.mjs`

### I-29 · Aviso de `core.hooksPath` global dizendo "foi trocado" (tarefa 25)

- **O que aconteceu:** com `core.hooksPath` definido na configuração global, a subida dizia que o valor
  "era ... e foi trocado", como se a configuração global do usuário tivesse sido alterada; só o valor do
  repositório tinha sido gravado. Mensagem que enganava, escrita numa tarefa anterior. Achado pelo agente
  da tarefa 25 na revalidação com `GIT_CONFIG_GLOBAL` simulado (cenário B de `docs/validacao-final.md`).
- **Mudança no harness:** `scripts/up.sh`, etapa do hook: lê também `git config --local core.hooksPath`
  e separa os dois casos. Valor local: "core.hooksPath desta cópia era ... e foi trocado". Valor global
  ou do sistema: "não foi alterado, mas nesta cópia o do repositório vence [...] (nos outros
  repositórios, nada muda)". Mensagem corrigida, sem teste automatizado: o `up.sh` não tem suíte, e a
  correção foi provada reexecutando o cenário.
- **Commit:** `37673ba` · `scripts/up.sh`

## Processo

### I-20 · Dois revisores plantando violações na mesma cópia (tarefa 06)

- **O que aconteceu:** o orquestrador pôs dois revisores de QA plantando violações na mesma cópia ao
  mesmo tempo. O sintoma foi um `G1 api/tsconfig.json` falso; a causa (pasta de saída única em
  `.balcao/gates`, em que os gates de um apagaram a saída do outro) foi identificada depois.
- **Mudança no harness:** `scripts/gates.sh`: "Uma pasta por execução" (`.balcao/gates/<data>-<pid>`),
  para que duas rodadas simultâneas na mesma cópia não se atropelem. A regra de processo que saiu daí
  (revisores que plantam, um por vez ou em cópias separadas) ficou com o orquestrador; não está no
  harness, e a I-21 mostra que ela não bastou.
- **Commit:** `27a8b3e` · `scripts/gates.sh`

### I-21 · Dois revisores escrevendo na mesma cópia de novo (tarefa 13)

- **O que aconteceu:** o orquestrador mandou o revisor "usuário" executar `scripts/violacao.sh` enquanto
  o revisor adversário plantava na mesma cópia: o primeiro achou ocupado o destino do exemplo R2, e o
  segundo viu o arquivo do R1 "reaparecer". Mesma classe da I-20, que não a evitou: a correção de lá
  vale só para a saída dos gates, não para outro script que escreve na cópia. Percebido pelo que os dois
  revisores relataram.
- **Mudança no harness:** só aviso, sem barreira. `docs/gates.md`, seção dos exemplos de violação:
  "Aplique um exemplo por vez e não rode dois `violacao.sh` ao mesmo tempo na mesma cópia: o script não
  tem trava." Sem trava: depende de o orquestrador seguir a regra.
- **Commit:** `86417c7` · `docs/gates.md`

### I-23 · Comando de bash executado no zsh da ferramenta

- **O que aconteceu:** os agentes de quase todas as tarefas escreveram comandos avulsos para bash, e o
  shell da ferramenta é zsh. Tarefas 02, 04, 05 e 11: glob sem aspas (`grep --include=*.ts`) abortou
  com "no matches found", e a saída vazia pareceu "limpo"; `for g in $PGS` não dividiu palavras;
  `PIPESTATUS` não existe. Tarefa 18: uma string de variáveis `$E` usada como prefixo de comando não
  foi dividida (127, nada rodou, e a cópia de teste ficou no ar até a rodada seguinte), e outro
  `grep --include=*.ts` sem aspas abortou. Tarefa 21: o código de saída ficou mascarado por `| tail`.
  Tarefa 22: `grep --include=*.sh` sem aspas. Os scripts do harness são bash e não sofrem disso; o erro
  está nos comandos do agente. Percebido pela saída de cada comando (vazia, 127 ou código errado).
- **Mudança no harness:** `AGENTS.md`, seção "Ambiente da cópia": aviso de 2 linhas de que o shell
  pode ser zsh, glob vai entre aspas, e laço, `PIPESTATUS` e divisão de palavras vão dentro de
  `bash -c '...'`, com o `echo codigo=$?` dentro dele (texto reescrito depois, na I-30). Só aviso: nada impede o agente de rodar um
  comando de bash no zsh; depende de ele ler o `AGENTS.md`.
- **Commit:** `c81de9e` · `AGENTS.md`

### I-30 · Código de saída medido depois de pipe, apesar do aviso da I-23

- **O que aconteceu:** mesmo depois do aviso da I-23, os agentes de duas tarefas seguidas (23 e 24)
  mediram `$?` depois de um pipe (`./scripts/gates.sh | tail; echo $?`) e leram o código do `tail`.
  Todos perceberam e repetiram a medição; não há resultado errado registrado. O aviso da I-23 não falava
  de pipe: a prova de que ele não bastava.
- **Mudança no harness:** `AGENTS.md`, as duas linhas do aviso de shell reescritas: a segunda diz que
  "Código de saída nunca se mede depois de pipe" (`cmd | tail; echo $?` dá o do `tail`) e manda
  redirecionar para arquivo antes de ler o `$?`. Só aviso: nada impede a medição errada.
- **Commit:** `37673ba` · `AGENTS.md`

### I-31 · Asserção que burla o tipo em teste (`as never`, `as unknown as`)

- **O que aconteceu:** na tarefa 10 um agente usou `as never` num teste para passar um falso parcial;
  nenhum gate acusava asserção que cala o compilador, e o caso ficou só anotado. Ao criar a regra
  (2026-11-29), havia cinco `as unknown as` em testes da API, pelo mesmo motivo. A revisão de QA da
  primeira versão da regra ainda apontou duas burlas triviais que ela deixava passar
  (`as unknown[] as T[]` e `x as T & never`), fechadas antes do commit.
- **Mudança no harness:** regra R8 no plugin de lint (`scripts/gates/plugin-eslint.mjs`), no modo
  rápido e no hook: acusa `as never`, `never` em intersecção e a dupla asserção por `unknown`
  (inclusive lista de `unknown`), com casos em `scripts/gates/plugin-eslint.test.mjs` e exemplo em
  `gates/violacoes/`. Os cinco testes foram reescritos com objetos completos. Os limites (alias,
  função genérica que força o tipo, `{} as T`) estão em [gates.md](gates.md#r8).
- **Commit:** `1e12b1a` · `scripts/gates/plugin-eslint.mjs`

## Erros observados sem mudança no harness

Material para a reavaliação do dono; nenhum destes tem mudança no harness que impeça a repetição.

- **Spec pedindo o próprio hash no mesmo commit** (orquestrador, spec 17): a primeira redação mandava
  o incidente citar "o hash do commit desta mudança" no mesmo commit da mudança, o que é impossível (um
  commit não cita o próprio hash). Pego pela revisão das specs e corrigido para dois commits.
  Faltaria: nada automático; a R7 agora barraria um hash inventado.
- **Proibição que o próprio pedido contradiz** (orquestrador, tarefa 21): as instruções ao agente
  diziam "não edite `docs/incidentes.md`", e depois o orquestrador pediu ao mesmo agente a correção de
  uma linha desse arquivo. O controle de permissões negou a edição, e a linha só foi corrigida na
  tarefa seguinte. Faltaria: instruções ao subagente sem proibição que o próprio pedido contradiga.
- **Scratchpad compartilhado com restos de outros agentes** (tarefa 25): a pasta temporária tinha
  restos de agentes anteriores, e um `git clone` falhou porque a pasta de destino já existia. O agente
  passou a usar uma subpasta própria. Faltaria: cada agente de validação receber uma pasta exclusiva.
- **`node` sem versão fora da cópia na validação** (tarefa 18): os ouvintes `node -e` que ocupariam as
  portas 4000 e 5173 foram lançados numa pasta sem `.tool-versions`; o asdf recusou ("No version is set
  for command node") e a primeira rodada do teste de porta ocupada não testou nada. Percebido pela saída
  (portas padrão escolhidas e ouvintes sem resposta); refeito com `ASDF_NODEJS_VERSION`. Mesma classe do
  item seguinte.
- **`node` do asdf fora da cópia** (tarefas 03 e 04): o shim falha (126) numa pasta sem
  `.tool-versions`. A tarefa 04 repetiu o erro com a armadilha já documentada (na época em `docs/pontos-em-aberto.md`; hoje em `docs/ambiente.md`)
  pela tarefa 03: documentação não bastou. Os scripts entram na raiz antes de chamar `node`
  (`entrar_na_copia`, em `scripts/lib/comum.sh`) e `docs/ambiente.md` explica o asdf, mas nada avisa
  quem roda `node` à mão fora da cópia. As tarefas 24 e 25 repetiram o erro (`node` rodado fora do
  repositório, recusado pelo asdf): a documentação continua não bastando. Faltaria: aviso no
  `AGENTS.md` para rodar `node` de dentro da cópia.
- **Config endurecida mudando o que o legado aceitava** (tarefa 02): `AI_MODE` virou enum e um valor
  desconhecido passou a derrubar a subida, quando o legado caía em `fake`; pego pela revisão de QA
  (S-02/U-02). Corrigido no código e no teste da aplicação (`api/src/config/env.test.ts`, que G3 roda),
  não no harness. Faltaria: nada além do teste; fica aqui porque o commit da correção é de aplicação.
- **Documento novo com fato errado** (tarefas 13 e 15): afirmação falsa sobre `includeEntryExports` em
  `docs/gates.md`; em `docs/ambiente.md` e `docs/arquitetura.md`, padrão de `WEB_HOST`, quem lê ambiente
  no front, onde nasce o `PrismaClient`. Pegos relendo ou na verificação de fatos da revisão; a R4 só
  vigia o `AGENTS.md`. Faltaria: uma verificação de caminhos e comandos citados nos outros documentos.
- **Comando documentado que falha em silêncio** (tarefa 15): `node scripts/lib/ambiente.mjs obter
  API_URL` sem ambiente no ar saía 1 sem mensagem. O comando passou a explicar o motivo, mas não há
  regra contra citar no `AGENTS.md` um comando que "roda" e engana. Faltaria: a R4 (ou um teste)
  executar os comandos citados.
- **`loadConfig()` no topo de módulo** (tarefa 02), contra a spec 02: pego pela revisão de QA, corrigido
  no código. Faltaria: regra que proíba chamar `loadConfig()` fora dos pontos de entrada e da
  composição.
- **`--amend` de commit de trabalho já clonado** (tarefa 14): conflito no `pull` do clone. Faltaria:
  regra no protocolo das tarefas contra amend de commit já clonado.
- **`npm install --save-dev` mudou a versão de um pacote já existente no lock** (tarefa 07), além do
  acréscimo pedido. Faltaria: conferência do diff do lock (só acréscimos) ao adicionar ferramenta.
- **`git checkout -- <arquivo>` para desfazer uma troca temporária apagou a edição de verdade** (tarefa
  24 e ajuste dos tipos do front): o agente trocou um tipo só para ver o teste de contrato falhar e
  desfez voltando o arquivo ao `HEAD`, levando junto a mudança ainda não commitada. Percebeu pelo
  `git diff` e reaplicou. Faltaria: orientação no protocolo das tarefas para desfazer troca temporária
  a partir de uma cópia do arquivo, nunca do `HEAD`, quando o arquivo tem mudança pendente.
- **Erro do orquestrador: tarefa contada do lado errado do aviso.** A primeira redação da I-30 punha a
  tarefa 21 entre as que erraram "depois do aviso" do zsh, quando ela rodou antes dele; pego pela
  auditoria de veracidade do painel final e corrigido para as tarefas 23 e 24. Faltaria: nada
  automático; a R7 confere hash e arquivo, não a ordem dos fatos.
