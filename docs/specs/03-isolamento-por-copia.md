# Spec 03 — Isolamento por cópia

## Objetivo

Definir o que torna uma cópia do repositório (clone ou worktree) independente das outras: identidade, portas, banco, anexos, processos e estado. As specs 04 (subida) e 05 (derrubada) implementam os comandos sobre este modelo.

## Modelo

Cada cópia é identificada pelo caminho absoluto real da sua raiz (`git rev-parse --show-toplevel`). Tudo que a cópia cria deriva dele.

| Recurso | Regra |
|---|---|
| Identidade | `balcao-<nome-da-pasta-normalizado>-<hash curto do caminho absoluto>`; é o nome do projeto do Docker Compose (`-p`). Duas pastas com o mesmo nome em lugares diferentes não colidem. O nome é normalizado para `[a-z0-9-]`; se sobrar vazio, a identidade é `balcao-<hash>`. O hash é calculado em Node. |
| Estado | pasta `.balcao/` na raiz da cópia, ignorada pelo Git. Guarda o arquivo de ambiente da cópia, PIDs, logs e anexos. |
| Banco | um container Postgres 16 por cópia, com volume próprio (nome derivado da identidade). A porta do host é **alocada pelo Docker** (`127.0.0.1::5432` no compose) e lida com `docker compose port`; não há sonda nem corrida para ela. O `docker-compose.yml` não depende de nenhuma variável, então derrubar funciona mesmo sem o estado da cópia. |
| Portas da API e do front | escolhidas livres, a partir de 4000 e 5173, e gravadas no estado. Uma nova subida da mesma cópia primeiro encerra os processos da própria cópia (pelo estado) e então reaproveita as portas gravadas se estiverem livres; só escolhe outras se um programa alheio as tomou. |
| Anexos | `<raiz da cópia>/.balcao/uploads/`, sempre como **caminho absoluto** em `UPLOAD_DIR` e no resumo da subida. |
| Worker | um processo por cópia, apontando para o banco da cópia. |
| Front | recebe `VITE_API_URL` com o endereço da API da própria cópia; a API recebe `WEB_ORIGIN` com a origem do front da própria cópia, nas formas `http://localhost:<porta>` e `http://127.0.0.1:<porta>`. |

## Requisitos

1. `docker-compose.yml` não fixa mais a porta 5432 do host nem nomes globais: a porta é alocada pelo Docker e os nomes vêm do projeto do Compose. O serviço tem `healthcheck` por TCP (`pg_isready -h 127.0.0.1`), para que a espera não confunda o servidor temporário da primeira inicialização com o banco pronto.
2. A verificação de porta livre é feita em Node (sem `lsof`/`ss`) e considera ocupada a porta em que já existe alguém escutando em `127.0.0.1`, `0.0.0.0`, `::1` ou `::`. API e front da cópia escutam em endereço que a sonda enxerga (o front, em `127.0.0.1`).
2a. **Corrida entre cópias:** se, apesar da sonda, um processo falhar ao ligar a porta (`EADDRINUSE`), a subida escolhe a próxima porta livre e tenta de novo, com limite de tentativas. Não há registro global de portas.
2b. **Corrida na mesma cópia:** a subida e a derrubada pegam uma trava da cópia (`mkdir .balcao/lock`, atômico). Uma segunda execução simultânea falha com mensagem clara; trava de execução morta é detectada e removida.
3. O arquivo de ambiente da cópia (`.balcao/env`) é gerado em Node, nunca editado à mão, é **completo** (todas as variáveis da spec 02) e é a única fonte das variáveis de API, worker, seed, migrations e front daquela cópia. A subida exporta essas variáveis para os processos que lança; `api/.env` não é gerado nem lido pela subida, e um `api/.env` antigo não muda o resultado (variável exportada tem precedência). Valores com espaço ou caractere especial são gravados com aspas.
4. Nada de uma cópia escreve fora da sua raiz, exceto o volume e o container do Docker com o nome da sua identidade.
5. `.gitignore` ignora `.balcao/`. `git status` fica limpo depois de subir e derrubar.
6. **Supervisão portável:** cada processo (API, worker, front) é lançado por um lançador em Node (`spawn` com `detached: true`), que cria um grupo de processos próprio. O estado grava, por processo, o PID líder do grupo e o horário de início dele (`ps -o lstart= -p <pid>`, igual em Linux e macOS). Encerrar é mandar o sinal para o grupo inteiro, o que alcança os filhos. Se o líder já morreu mas o grupo ainda tem processo vivo (`kill -0` no grupo), o grupo é encerrado do mesmo jeito: PID ausente não é PID reutilizado.
7. A subida lança API e worker **sem modo watch** (`tsx`, não `tsx watch`): plantar e remover arquivos em `api/src/` durante os gates não reinicia a cópia no ar.
8. Remover ou mover a pasta de uma cópia sem derrubar deixa container e volume órfãos; `docs/ambiente.md` orienta a rodar `./scripts/down.sh --purge` antes e mostra como localizar sobras pelo prefixo `balcao-`.

## Fora de escopo

Concorrência entre dois workers no mesmo banco (não ocorre: um banco por cópia) e qualquer ambiente que não seja o local.

## Critérios de aceite

- Duas cópias sobem ao mesmo tempo e informam portas, banco e pasta de anexos diferentes.
- Um chamado criado numa cópia não aparece na outra; o anexo enviado numa só existe na pasta de anexos dela.
- Com as portas 4000, 5173 e 5432 ocupadas por outro programa (inclusive só em `::1`), a cópia sobe em outras portas.
- Uma cópia numa pasta com espaço no nome (ex.: `copia b`) sobe, e o anexo enviado aparece em `<cópia>/.balcao/uploads`.
- Duas subidas disparadas ao mesmo tempo em duas cópias terminam com código 0 e portas distintas; duas na mesma cópia não deixam processo duplicado.
- `git status --porcelain` fica vazio depois de subir, rodar os gates e derrubar.
