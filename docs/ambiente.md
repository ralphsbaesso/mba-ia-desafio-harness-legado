# Ambiente

Como o Balcão sobe e cai, o que é de cada cópia e o que fazer quando algo dá errado. **Fonte da
verdade:** o comportamento é o dos scripts (`scripts/up.sh`, `scripts/down.sh`, `scripts/lib/`); as
specs [03](specs/03-isolamento-por-copia.md), [04](specs/04-subida.md) e [05](specs/05-derrubada.md)
registram o que foi pedido; este arquivo traz o que quem opera precisa saber e não está na saída dos
scripts. Gates: [gates.md](gates.md). Código: [arquitetura.md](arquitetura.md).

Nos exemplos, `<API>`, `<id>` e `<raiz>` são o que a subida desta cópia informou (endereço da API,
identidade e pasta). Nenhuma porta vale para toda cópia: API e front começam a procurar porta livre
em 4000 e 5173; o banco escuta na 5432 só dentro do container, e no host a porta é escolhida pelo Docker.

## Pré-requisitos

Linux ou macOS com Git, Docker (com `docker compose` v2.1 ou mais novo) e Node.js 22 ou superior. A
versão exata está em `.tool-versions` (asdf). Nada mais (sem `make`, `jq`, `lsof`, `psql` local). A
subida confere tudo isso e diz o que falta.

## Subida: `./scripts/up.sh`

Roda de qualquer pasta (age sempre na cópia que contém o script). A saída marca cada etapa com
`==> <etapa>` e explica o que faz nela (portas escolhidas, dependências instaladas, seed aplicada ou
não). Se falhar, diz a etapa, mostra o fim do log dela, diz em que estado a cópia ficou e o próximo
passo; os processos que ela iniciou são encerrados e o container do banco fica para a próxima. O fim
da saída é o que importa:

```text
Balcão no ar (<id>), em 19 s
  API:      http://localhost:<porta da API>
  Front:    http://localhost:<porta do front>
  Banco:    postgresql://balcao:balcao@127.0.0.1:<porta do banco>/balcao
  Anexos:   <raiz>/.balcao/uploads
  Logs:     <raiz>/.balcao/logs
  Derrubar: ./scripts/down.sh (preserva banco e anexos; --purge apaga tudo)
  Contas:   admin@balcao.dev / Admin@123, agente@balcao.dev / Agente@123, cliente@balcao.dev / Cliente@123
```

**Repetível:** rodar de novo sem derrubar reinicia API, worker e front e mantém banco, anexos e, se
ainda livres, as portas. API e worker rodam por `tsx` **sem watch**: é rodando a subida de novo que
código novo deles entra no ar (o front, pelo Vite, recarrega sozinho). Dependências só são
reinstaladas (`npm ci`) quando falta `node_modules` ou o `package-lock.json` mudou; migrations
pendentes são aplicadas (`prisma migrate deploy`); a seed é idempotente (com `admin@balcao.dev`
presente, não toca em nada).

**Reler um valor** depois da primeira subida, sem subir de novo: `node scripts/lib/ambiente.mjs obter API_URL`
(ou `WEB_PORT`, `DATABASE_URL`, `UPLOAD_DIR`). Numa cópia que nunca subiu, ele sai com 1 e diz
"esta cópia ainda não tem ambiente: rode ./scripts/up.sh".

## Derrubada: `./scripts/down.sh`

Encerra API, worker e front registrados em `.balcao/processos/` (SIGTERM no grupo, SIGKILL no que
sobrar; nunca procura processo por nome nem por porta) e remove o container do banco. Docker parado
não impede encerrar os processos. No fim, resume o que encerrou e o que preservou.

**Preserva**, por padrão: o volume do banco, `.balcao/uploads/` (anexos), as portas gravadas em
`.balcao/env` e os logs. A próxima subida continua de onde parou.

**`./scripts/down.sh --purge`** apaga também, de forma irreversível, o volume do banco
(`down -v`, conferido depois) e a pasta `.balcao/` inteira. Avisa antes o que vai apagar. Mantém
`.balcao/` se algum processo não morreu (o registro é o único jeito de alcançá-lo) ou se o volume
não foi apagado.

Saída: 0 (inclusive com nada no ar), 1 em falha (trava de outra execução, processo que não morre,
Docker sem resposta), 2 opção desconhecida. Rodar de novo é seguro.

## Isolamento por cópia

Cada clone ou worktree é uma cópia independente; tudo deriva do caminho real da raiz.

| Recurso | Como fica isolado |
|---|---|
| Identidade | `balcao-<nome da pasta normalizado>-<10 hex do sha256 do caminho>`; ver com `node scripts/lib/identidade.mjs id`. É o projeto do Compose: container `<id>-db-1`, volume `<id>_pgdata` |
| Portas da API e do front | Escolhidas livres a partir de 4000 e 5173 e gravadas em `.balcao/env`; a sonda é em Node e enxerga quem escuta em `127.0.0.1`, `0.0.0.0`, `::1` e `::` |
| Banco | Um Postgres 16 por cópia. A porta do host é escolhida pelo Docker, só em `127.0.0.1`, e pode mudar quando o container é recriado: a subida relê a cada vez |
| Anexos | `<raiz>/.balcao/uploads/`, caminho absoluto em `UPLOAD_DIR` |
| Worker | Um por cópia, no banco da cópia |
| Front ↔ API | O front recebe `VITE_API_URL` com a API da própria cópia; escuta só em `127.0.0.1`, com porta estrita |
| CORS | A API aceita a origem do front da própria cópia nas duas formas, `http://localhost:<porta>` e `http://127.0.0.1:<porta>` (`WEB_ORIGIN`) |
| Credenciais | Iguais em todas as cópias: banco `balcao`/`balcao`, `JWT_SECRET=dev-secret` (um token vale em outra cópia; ver [pontos-em-aberto.md](pontos-em-aberto.md)) |

Nada de uma cópia é escrito fora da raiz dela, fora o container e o volume com o nome da identidade.

## A pasta `.balcao/`

Ignorada pelo Git. Criada pela subida; os gates e `./scripts/violacao.sh` também escrevem nela.

| Caminho | Conteúdo |
|---|---|
| `.balcao/env` | Variáveis da cópia, uma `CHAVE="valor"` por linha. Gerado a cada subida: não edite |
| `.balcao/logs/` | `api.log`, `worker.log`, `web.log` (saída dos processos, acumulada entre subidas); `up-*.log` (etapas da última subida: banco, Prisma, saúde, início de cada processo); `npm-api.log`, `npm-web.log` (do `npm ci` da subida ou dos gates) |
| `.balcao/uploads/` | Anexos dos chamados |
| `.balcao/processos/` | Um `<nome>.json` por processo (PID, horário de início, comando, log). Listar: `node scripts/lib/processo.mjs listar` |
| `.balcao/lock/` | Trava, só enquanto uma subida ou derrubada roda |
| `.balcao/gates/` | Saída bruta de cada execução dos gates (`ultima` aponta para a mais recente) |
| `.balcao/violacoes/` | Anotações de `./scripts/violacao.sh` (pastas que o `aplicar` criou) |
| `.balcao/contrato-front-*/` | `.ts` e `tsconfig.json` gerados pelo [teste de contrato do front](#teste-de-contrato-do-front); só ficam quando ele falha |

## Variáveis de ambiente

A subida grava todas em `.balcao/env` e as exporta para API, worker, front, migrations e seed. Os
valores e padrões não são repetidos aqui: os da subida estão em `montarAmbiente`
(`scripts/lib/ambiente.mjs`) e no próprio `.balcao/env`; os padrões de quando ninguém define (uso
manual, sem a subida), em `api/src/config/env.ts` (API), `web/src/config/index.ts` e
`web/vite.config.ts` (front).

| Variável | Para que serve | Quem lê | Definida pela subida |
|---|---|---|---|
| `DATABASE_URL` | Banco da API, do worker, da seed e das migrations | `api/src/config/env.ts`, Prisma | sim, com a porta do banco da cópia |
| `PORT` | Porta da API | `api/src/config/env.ts` | sim, a escolhida para a cópia |
| `WEB_ORIGIN` | Origens aceitas pelo CORS, separadas por vírgula | `api/src/config/env.ts` | sim, as duas formas da origem do front da cópia |
| `UPLOAD_DIR` | Pasta dos anexos | `api/src/config/env.ts` | sim, `<raiz>/.balcao/uploads` |
| `JWT_SECRET` | Assinatura dos tokens | `api/src/config/env.ts` | sim, igual em todas as cópias |
| `AI_MODE` | Só o valor exato `openai` liga a OpenAI; qualquer outro é fake | `api/src/config/env.ts` | sim, `fake` |
| `OPENAI_API_KEY` | Chave da OpenAI | `api/src/config/env.ts` | sim, vazia de propósito (um `api/.env` antigo não injeta chave) |
| `TRIAGE_INTERVAL_MS` | Pausa entre rodadas do worker | `api/src/config/env.ts` | sim |
| `NODE_ENV` | `development`, `test` ou `production` (nível de log do Prisma) | `api/src/config/env.ts` | sim, `development` |
| `WEB_PORT` | Porta do front | `web/vite.config.ts` | sim, a escolhida para a cópia |
| `WEB_HOST` | Endereço em que o front escuta (sem ela, o Vite usa `localhost`) | `web/vite.config.ts` | sim, `127.0.0.1` |
| `VITE_API_URL` | Endereço da API para o front | `web/src/config/index.ts` | sim, a API da cópia |
| `API_URL` | Endereço da API, para a caixa-preta, o teste de contrato do front e consulta | `blackbox/` (se passada), `scripts/contrato-front/` (obrigatória) | sim, igual a `VITE_API_URL` |
| `BALCAO_IDENTIDADE`, `BALCAO_RAIZ`, `BALCAO_ESTADO`, `BALCAO_PORTA_DB` | Informativas (identidade, raiz, `.balcao/`, porta do banco) | ninguém na aplicação | sim |

No front, `import.meta.env` só é lido em `web/src/config/` (G5); `web/vite.config.ts` fica fora de
`web/src/` e lê `process.env` (`WEB_PORT`, `WEB_HOST`) fora do alcance do G5 (ver
[pontos-em-aberto.md](pontos-em-aberto.md)).

Regras da leitura na API (`api/src/config/env.ts`). Diferem do legado de propósito, porque ele
quebrava de forma pior: valor vazio ou só de espaços conta como ausente e usa o padrão (inclusive
`JWT_SECRET="  "`); `PORT` e `TRIAGE_INTERVAL_MS` não numéricos fazem a API falhar ao subir, dizendo
o valor; `UPLOAD_DIR` relativo é resolvido a partir da pasta do processo; cada item de `WEB_ORIGIN`
precisa ser uma origem exata (`esquema://host[:porta]`) ou `*` (aceito, como no legado). Um
`api/.env` (copiado de `api/.env.example`) só serve para rodar algo à mão fora da subida e só
preenche variável ausente: na subida, não vale. Para rodar um comando com as variáveis da cópia:
`cd api && node ../scripts/lib/ambiente.mjs executar -- <comando>`.

Variável nova: [arquitetura.md](arquitetura.md#onde-entra-cada-tipo-de-código-novo).

## Duas cópias ao mesmo tempo

Exemplo, com uma worktree `copia-b` ao lado da cópia atual:

```bash
git worktree add ../copia-b
cd ../copia-b && ./scripts/up.sh
```

A segunda subida informa outras portas, outro banco e outra pasta de anexos. Derrube cada uma na
própria pasta (`./scripts/down.sh`). Para remover a worktree: `./scripts/down.sh --purge` nela e depois
`git worktree remove ../copia-b` a partir da outra. O hook (`core.hooksPath`) vale para todas as
worktrees do repositório.

## Caixa-preta

A suíte `blackbox/` é o contrato da API (o resultado medido no legado está em [linha-de-base.md](linha-de-base.md)). Ela tem dependências próprias, que a subida não
instala. Com a cópia no ar (o worker também: triagem e estatísticas dependem dele), a partir da raiz:

```bash
cd blackbox && npm ci && API_URL=<API> npm test
```

`<API>` é a linha `API:` da subida, sem barra final. Sem `API_URL`, a suíte usa um endereço padrão
que pode ser de outra cópia: sempre passe. Estouro de tempo em `triage` ou `stats` costuma ser worker
parado (veja `.balcao/logs/worker.log`), não regressão; falha é falha: investigue antes de rodar de
novo. Teste a teste: `npm test -- --reporter=verbose`.

## Teste de contrato do front

Confere os tipos de `web/src/api/` com as respostas reais da API (spec
[21](specs/21-teste-de-contrato-do-front.md)); como o script faz isso está no comentário do topo de
`scripts/contrato-front/contrato-front.mjs`. Com a cópia no ar, a partir da raiz:

```bash
API_URL=<API> node scripts/contrato-front/contrato-front.mjs
```

`<API>` é a linha `API:` da subida (ou `$(node scripts/lib/ambiente.mjs obter API_URL)`).

- **Só host local** (`localhost`, `127.0.0.1` ou `[::1]`): o script envia as senhas da seed e cria
  dados; outro host é erro de uso, antes de qualquer requisição. Redirecionamento não é seguido.
- **Saída:** 0 os tipos batem; 1 divergência, com o erro do `tsc` sob `DIVERGE <resposta> (<rota>) →
  <tipo>` (o erro cita o campo: `Types of property 'title' are incompatible`, `Property 'url' is
  missing`); 2 erro de uso, API fora do ar ou resposta inesperada (status, campo de que precisa,
  listagem vazia).
- **O que cria na cópia:** a cada execução, um chamado do cliente da seed (`Contrato do front
  <data>`), uma resposta e um anexo `contrato-front.txt` (em `.balcao/uploads/`), como a caixa-preta.
- **Arquivo gerado:** `.balcao/contrato-front-<aleatório>/` (`contrato.ts` e `tsconfig.json`), apagado
  quando passa; quando falha, fica para leitura (apague à mão). O token do login não vai para ele.
- **Limites:**
  - campo a mais na resposta não é falha;
  - só o que veio nesta execução é conferido: um `null` que nunca veio não prova o tipo não nulo, um
    status que não apareceu não é testado, e array vazio não valida item (por isso a listagem e o
    detalhe precisam vir com itens); em `Reply.author.role`, só o papel de quem respondeu (o cliente)
    é conferido: uma união sem `agent` ou `admin` passaria;
  - os dicionários de `Stats` (`byStatus`, `byCategory`, `byPriority`, com chaves conhecidas: a API
    devolve sempre todas, zeradas quando não há chamado, e categoria e prioridade nulas contam em
    `untriaged`) são a exceção ao "campo a mais": chave que falta, valor que não é número e chave
    desconhecida (um status novo) falham; esta sai como `chave desconhecida em '<campo>'`. Os
    dicionários são uma lista no script (`DICIONARIOS`): um campo novo desse tipo, ou aninhado, só é
    conferido assim depois de entrar nela; fora dela, chave a mais é campo a mais;
  - sugestão de resposta e cadastro ficam de fora;
  - não roda nos gates, que não têm ambiente no ar: rode-o quando mudar um tipo em `web/src/api/` ou
    uma resposta da API.

## Testes

### Unitários

`api/src/**/*.test.ts`, ao lado do código, sem banco: `cd api && npm test`. Também rodam no gate G3.

### Testes de integração

`api/test/integration/` testa os repositórios contra um banco separado, `balcao_test`, que a subida
não cria. Os testes apagam todos os dados do banco que recebem: nunca os aponte para o banco `balcao`
da cópia. Com a cópia no ar, a partir da raiz:

```bash
ID=$(node scripts/lib/identidade.mjs id)
docker compose -p "$ID" -f docker-compose.yml exec -T db psql -U balcao -c "CREATE DATABASE balcao_test"
TESTE="postgresql://balcao:balcao@127.0.0.1:$(node scripts/lib/ambiente.mjs obter BALCAO_PORTA_DB)/balcao_test"
cd api
DATABASE_URL="$TESTE" ./node_modules/.bin/prisma migrate deploy
DATABASE_URL_TEST="$TESTE" npm run test:integration
```

O `CREATE DATABASE` só é preciso uma vez por volume (depois dá "already exists"); o `migrate deploy`,
a cada migration nova. O banco de teste some com `./scripts/down.sh --purge`.

### Testes dos scripts

Subida, derrubada, gates e o teste de contrato do front têm testes próprios, sem ambiente no ar
(os do contrato usam o `tsc` de `web/node_modules`, instalado pela subida ou pelos gates):

```bash
node --test scripts/lib/*.test.mjs scripts/gates/*.test.mjs scripts/contrato-front/*.test.mjs
```

## Olhar os dados

`cd api && node ../scripts/lib/ambiente.mjs executar -- ./node_modules/.bin/prisma studio --port <porta livre>`
abre o Prisma Studio no banco da cópia (sem `--port`, ele usa uma porta fixa que outra cópia pode ter
tomado). Ou conecte-se ao endereço da linha `Banco:` com o cliente que preferir.

## Solução de problemas

**Porta ocupada.** A subida escolhe outra sozinha e diz qual (ex.: "API: porta 4000 ocupada, usando 4001").
Nunca encerre o processo que está numa porta: pode ser de outra cópia ou de outro sistema. Se o front
abre mas não fala com a API, confira que está usando o endereço da linha `Front:` desta cópia (o CORS
só aceita a origem do front da própria cópia).

**Docker parado ou sem permissão.** A subida para na etapa "pré-requisitos" com a saída do
`docker info`. Inicie o Docker (Docker Desktop, ou `sudo systemctl start docker`). No Linux,
"permission denied" em `/var/run/docker.sock` é falta do grupo: `sudo usermod -aG docker "$USER"` e
entre de novo na sessão. A derrubada com o Docker parado encerra os processos e avisa que o container
ficou; rode `./scripts/down.sh` de novo com o Docker no ar.

**Subida que falhou no meio.** Leia as últimas linhas: etapa, fim do log, estado e próximo passo. Os
logs completos ficam em `.balcao/logs/` (`up-prisma.log`, `up-banco.log`, `api.log` etc.). Corrija e
rode `./scripts/up.sh` de novo: ela é repetível e encerra o que sobrou da tentativa anterior. Uma
seed que falha com as contas da seed alteradas: veja o último item.

**Chamado parado em "Em triagem".** O worker caiu ou falhou: veja `.balcao/logs/worker.log` e
`node scripts/lib/processo.mjs listar` (campo `vivo`). `./scripts/up.sh` o reinicia. Chamado com
`[falha-ia]` no título falha na triagem de propósito.

**`.balcao/` apagada com a cópia no ar.** O registro dos processos sumiu: `./scripts/down.sh` remove o
container, mas não alcança API, worker e front (o volume fica). Ache-os pela raiz da cópia, **com a
barra final** (sem ela, procurar `/x/balcao` também lista os processos de `/x/balcao-feature`, outra
cópia), e confira cada linha antes de encerrar o grupo inteiro:

```bash
ps -o pid,pgid,args -u "$USER" | grep -F "<raiz>/"
kill -TERM -- -<PGID>             # um por grupo listado
```

Depois, `./scripts/up.sh` recria tudo. As portas podem mudar, e o banco continua no volume.

**Pasta movida ou apagada sem derrubar.** A identidade vem do caminho: na pasta nova, a cópia é outra.
Os processos continuam registrados em `.balcao/` (se ela foi junto) e `./scripts/down.sh` na pasta
nova os encerra, mas o container e o volume da identidade antiga ficam órfãos. Ache as sobras pelo
prefixo e remova pela identidade antiga (o `<id>` é o nome do container sem o `-db-1`):

```bash
docker ps -a --filter name=balcao- --format '{{.Names}} {{.Status}}'
docker volume ls --filter name=balcao-
docker compose -p <id> down -v
```

Confira o nome antes: outras cópias do Balcão no ar usam o mesmo prefixo. Para não chegar aqui:
`./scripts/down.sh --purge` antes de mover ou apagar a pasta.

**`git commit` para em "Author identity unknown".** Sem `user.name` e `user.email` (num clone novo
ou numa máquina sem configuração global), o Git recusa o commit antes de chamar o hook, e o bloqueio de
tipos e lint nunca aparece. A subida avisa (na etapa "hook do Git" e no resumo final), sem falhar.
Configure na cópia (ou com `--global`, para todas): `git config user.name "<nome>"` e
`git config user.email "<email>"`.

**Node gerenciado por asdf.** `.tool-versions` fixa o Node da cópia. Os scripts entram na raiz antes
de chamar `node`, então o shim do asdf encontra a versão; se ela não estiver instalada, o asdf recusa
("No preset version installed for command node"): `asdf install nodejs` na raiz instala a do arquivo. Qualquer Node
22 ou superior no `PATH` também serve. Sem ele (shim sem a versão, `node` ausente ou de outra
versão major), a subida falha na etapa "pré-requisitos" e `./scripts/gates.sh` sai com código 4,
sem instalar nem verificar nada; os dois mostram o que `node -v` respondeu.

**Contas da seed removidas ou alteradas à mão.** A seed considera o banco semeado se
`admin@balcao.dev` existe. Sem o admin e com as outras contas, ela falha na unicidade e a subida
sugere `./scripts/down.sh --purge`; com o admin e sem as outras, nada é recriado. Nos dois casos,
`./scripts/down.sh --purge` e `./scripts/up.sh` recriam o banco da cópia com as três contas (apaga os
chamados e anexos dela).

**Gates acusam sem motivo aparente.** Leia a seção da regra em [gates.md](gates.md); a saída bruta de
cada ferramenta está em `.balcao/gates/ultima/`.
