#!/usr/bin/env bash
# Sobe a cópia inteira (banco, API, worker e front) a partir de um clone limpo. Pode ser repetido:
# os processos da cópia são sempre reiniciados, banco e anexos ficam, as portas se mantêm.
# Spec: docs/specs/04-subida.md (modelo de cópia: docs/specs/03-isolamento-por-copia.md).
#
# Bash 3.2 (macOS). A infraestrutura comum está em scripts/lib/comum.sh; o que é difícil em bash
# (identidade, portas, arquivo de ambiente, trava, processos, sonda HTTP) está em scripts/lib/*.mjs.
set -u

PRAZO_SAUDE_S=60
JANELA_INICIO_S=2
MAX_TENTATIVAS_PORTA=5
LINHAS_DE_LOG=40
PORTA_PADRAO_API=4000
PORTA_PADRAO_WEB=5173

# shellcheck source=lib/comum.sh
. "$(cd "$(dirname "$0")" && pwd -P)/lib/comum.sh" || exit 1
entrar_na_copia "$0" || exit 1

# 1 depois que "encerrar processos anteriores" passou: dali em diante, com a trava em mãos, tudo
# o que está registrado na cópia foi iniciado por esta execução.
PROCESSOS_DESTA_SUBIDA=0
BANCO_TOCADO=0
ID=""
LOGS=""

ao_sair() {
  local codigo=$?
  # Ignorar (não restaurar): um segundo sinal não interrompe a limpeza nem deixa a trava presa.
  trap '' INT TERM HUP
  parar_progresso
  if [ "$codigo" -ne 0 ]; then
    # 128+N: sinal recebido aqui (trap) ou repassado pelo lançador (iniciar).
    if [ "$codigo" -ge 129 ] && [ "$codigo" -le 192 ]; then
      aviso "" && aviso "Subida interrompida por sinal na etapa \"$ETAPA\"."
    fi
    if [ "$PROCESSOS_DESTA_SUBIDA" = 1 ]; then
      aviso "Encerrando os processos que esta subida iniciou..."
      repetir 5 node "$LIB/processo.mjs" parar --todos >&2 ||
        aviso "ATENÇÃO: nem tudo foi encerrado; confira com: node scripts/lib/processo.mjs listar"
      aviso "Estado: a cópia ficou parada (API, worker e front fora do ar)."
      if [ "$BANCO_TOCADO" = 1 ]; then
        aviso "O container do banco ($ID) ficou no ar com os dados; a próxima subida o reaproveita."
        aviso "Só se quiser recomeçar do zero, isto apaga o banco desta cópia (container e dados):"
        aviso "  docker compose -p $ID -f \"$RAIZ/docker-compose.yml\" down -v"
      fi
      aviso "Próximo passo: corrija a causa acima e rode ./scripts/up.sh de novo."
    else
      aviso "Estado: nada foi alterado (processos da cópia que estavam no ar continuam como estavam)."
      aviso "Próximo passo: corrija a causa acima e rode ./scripts/up.sh de novo."
    fi
    [ -z "$LOGS" ] || aviso "Logs: $LOGS"
    aviso "Subida falhou (código $codigo)."
  fi
  repetir 5 soltar_trava >&2 || aviso "ATENÇÃO: não foi possível liberar a trava da cópia ($ESTADO/lock)"
  exit "$codigo"
}
trap ao_sair EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# ---------------------------------------------------------------------------------------------
etapa "pré-requisitos"
command -v git >/dev/null 2>&1 || falhar "git não encontrado no PATH. Instale o Git."
exigir_node || falhar "$NODE_PROBLEMA"
command -v npm >/dev/null 2>&1 || falhar "npm não encontrado no PATH (vem com o Node.js)."
command -v docker >/dev/null 2>&1 || falhar "docker não encontrado no PATH. Instale o Docker."
if ! ERRO_DOCKER=$(docker info 2>&1 >/dev/null); then
  falhar "o Docker não está respondendo (\`docker info\` falhou):
$(printf '%s\n' "$ERRO_DOCKER" | head -n 5 | sed 's/^/    /')
Causas comuns: o Docker não está iniciado (Docker Desktop, ou \`sudo systemctl start docker\`); no Linux,
falta de permissão no socket /var/run/docker.sock (adicione seu usuário ao grupo docker e entre de novo)."
fi
docker compose version >/dev/null 2>&1 || falhar "\`docker compose\` (plugin v2) não encontrado. Instale o Docker Compose v2."
docker compose up --help 2>/dev/null | grep -q -- '--wait' ||
  falhar "seu \`docker compose\` não tem \`up --wait\`. Atualize o Docker Compose (2.1 ou mais novo)."

# ---------------------------------------------------------------------------------------------
etapa "identidade da cópia"
identificar_copia || falhar "não foi possível identificar a cópia (ela precisa ser um clone ou worktree Git)"
mkdir -p "$LOGS" "$ESTADO/uploads" || falhar "não foi possível criar $ESTADO"
info "    $ID em $RAIZ"
[ -f "$ESTADO/env" ] ||
  info "    Primeira subida desta cópia: instala dependências e pode baixar a imagem do Postgres; pode levar alguns minutos."

# ---------------------------------------------------------------------------------------------
etapa "trava da cópia"
pegar_trava "scripts/up.sh" ||
  falhar "outra subida ou derrubada está em andamento nesta cópia (mensagem acima). Espere ela terminar."

# ---------------------------------------------------------------------------------------------
# Antes de sondar as portas: assim a API e o front antigos da cópia não contam como porta ocupada.
etapa "encerrar processos anteriores da cópia"
# Marcado ANTES de parar: se esta etapa falhar ou for interrompida no meio, a cópia pode ter
# ficado parcialmente parada, e a limpeza termina de parar em vez de dizer "nada foi alterado".
PROCESSOS_DESTA_SUBIDA=1
SAIDA_PARAR=$(node "$LIB/processo.mjs" parar --todos 2>&1)
ST_PARAR=$?
[ -z "$SAIDA_PARAR" ] || printf '%s\n' "$SAIDA_PARAR" | sed 's/^/    /'
[ "$ST_PARAR" -eq 0 ] ||
  falhar "não foi possível encerrar os processos anteriores da cópia (veja acima); alguns podem ter sido encerrados, nada foi iniciado"

# ---------------------------------------------------------------------------------------------
etapa "portas da API e do front"
# escolher_porta <rótulo> <anterior> <padrão> <evitar>: a anterior, se ainda livre; senão a
# próxima livre a partir do padrão. Diz na hora quando a porta não é a padrão.
escolher_porta() {
  local rotulo=$1 anterior=$2 padrao=$3 evitar=$4 porta
  if eh_numero "$anterior" && [ "$anterior" != "$evitar" ] && node "$LIB/porta.mjs" livre "$anterior" >/dev/null; then
    porta=$anterior
  else
    porta=$(node "$LIB/porta.mjs" proxima "$padrao" --evitar "$evitar") && eh_numero "$porta" || return 1
  fi
  if [ "$porta" = "$padrao" ]; then
    info "    $rotulo: porta $porta" >&2
  elif [ "$porta" = "$anterior" ]; then
    info "    $rotulo: porta $porta (fora do padrão $padrao; mantida da subida anterior desta cópia)" >&2
  elif eh_numero "$anterior"; then
    info "    $rotulo: porta $anterior (da subida anterior) ocupada, usando $porta" >&2
  else
    info "    $rotulo: porta $padrao ocupada, usando $porta" >&2
  fi
  printf '%s\n' "$porta"
}
PORTA_API_ANTERIOR=$(node "$LIB/ambiente.mjs" obter PORT 2>/dev/null) || PORTA_API_ANTERIOR=""
PORTA_WEB_ANTERIOR=$(node "$LIB/ambiente.mjs" obter WEB_PORT 2>/dev/null) || PORTA_WEB_ANTERIOR=""
PORTA_API=$(escolher_porta API "$PORTA_API_ANTERIOR" "$PORTA_PADRAO_API" "") ||
  falhar "não foi possível escolher a porta da API"
PORTA_WEB=$(escolher_porta front "$PORTA_WEB_ANTERIOR" "$PORTA_PADRAO_WEB" "$PORTA_API") ||
  falhar "não foi possível escolher a porta do front"

# ---------------------------------------------------------------------------------------------
# Spec 11. A configuração é do repositório (vale para todas as worktrees); o caminho relativo resolve
# para o .githooks/ da worktree em que o commit acontece. Sem as GIT_* herdadas: um GIT_DIR de fora
# faria o config ser gravado em outro repositório. O hook é requisito: sem ele executável, a subida
# falha (o Git ignora em silêncio um hook sem o bit de execução: zip, core.fileMode=false, chmod -x).
git_da_copia() { env -u GIT_DIR -u GIT_WORK_TREE -u GIT_INDEX_FILE -u GIT_COMMON_DIR git -C "$RAIZ" "$@"; }
if [ -d "$RAIZ/.githooks" ]; then
  etapa "hook do Git"
  HOOK="$RAIZ/.githooks/pre-commit"
  [ -f "$HOOK" ] || falhar ".githooks/pre-commit não existe nesta cópia; restaure com: git checkout -- .githooks/pre-commit"
  if [ ! -x "$HOOK" ]; then
    chmod +x "$HOOK" 2>/dev/null && [ -x "$HOOK" ] ||
      falhar ".githooks/pre-commit não é executável e não foi possível dar o bit (chmod +x); sem ele o Git ignora o hook" ""         "Rode chmod +x .githooks/pre-commit (num sistema de arquivos que guarde permissões) e suba de novo."
    info "    .githooks/pre-commit estava sem o bit de execução (zip, core.fileMode=false?): reposto com chmod +x"
  fi
  # Hooks próprios em .git/hooks: lidos ANTES de gravar core.hooksPath (depois disso, --git-path hooks
  # já devolveria .githooks). O diretório comum serve a todas as worktrees.
  # O valor em vigor pode vir da config global ou do sistema (Husky, ferramenta corporativa): aí o
  # valor gravado no repositório só vence nesta cópia, e o global continua valendo nos outros.
  HOOKS_ANTES=$(git_da_copia config core.hooksPath 2>/dev/null) || HOOKS_ANTES=""
  HOOKS_LOCAL=$(git_da_copia config --local core.hooksPath 2>/dev/null) || HOOKS_LOCAL=""
  DIR_COMUM=$(git_da_copia rev-parse --git-common-dir 2>/dev/null) || DIR_COMUM=""
  case $DIR_COMUM in
    '') ;;
    /*) ;;
    *) DIR_COMUM="$RAIZ/$DIR_COMUM" ;;
  esac
  HOOKS_PROPRIOS=""
  if [ -n "$DIR_COMUM" ] && [ -d "$DIR_COMUM/hooks" ]; then
    for f in "$DIR_COMUM/hooks"/*; do
      case $f in *.sample) continue ;; esac
      [ -f "$f" ] && [ -x "$f" ] && HOOKS_PROPRIOS="$HOOKS_PROPRIOS ${f##*/}"
    done
  fi
  git_da_copia config core.hooksPath .githooks ||
    falhar "não foi possível gravar core.hooksPath (git config core.hooksPath .githooks)"
  info "    hook de pre-commit ativo: core.hooksPath=.githooks (tipos e lint antes de cada commit, em todas as worktrees)"
  if [ -n "$HOOKS_ANTES" ] && [ "$HOOKS_ANTES" != .githooks ]; then
    if [ "$HOOKS_LOCAL" = "$HOOKS_ANTES" ]; then
      info "    aviso: core.hooksPath desta cópia era \"$HOOKS_ANTES\" e foi trocado; os hooks de lá não rodam mais. Desfazer: git config --unset core.hooksPath"
    else
      info "    aviso: core.hooksPath global ou do sistema (\"$HOOKS_ANTES\") não foi alterado, mas nesta cópia o do repositório vence: os hooks de lá não rodam aqui (nos outros repositórios, nada muda). Desfazer: git config --unset core.hooksPath"
    fi
  fi
  if [ -n "$HOOKS_PROPRIOS" ]; then
    info "    aviso: hooks próprios em .git/hooks (${HOOKS_PROPRIOS# }) deixam de rodar enquanto core.hooksPath estiver ativo. Desfazer: git config --unset core.hooksPath"
  fi
  # Sem identidade, `git commit` para em "Author identity unknown" ANTES de chamar o hook: o bloqueio
  # do hook nunca aparece. `git var` resolve a identidade como o commit resolve (config local, global
  # e do sistema, EMAIL, GIT_AUTHOR_*/GIT_COMMITTER_*) e falha nos mesmos casos. Não é erro: avisa
  # aqui e no resumo final.
  SEM_IDENTIDADE=""
  if ! git_da_copia var GIT_AUTHOR_IDENT >/dev/null 2>&1 ||
    ! git_da_copia var GIT_COMMITTER_IDENT >/dev/null 2>&1; then
    SEM_IDENTIDADE=1
    info "    aviso: o Git desta cópia não tem identidade (user.name e user.email); sem ela, git commit para"
    info "    em \"Author identity unknown\" antes de rodar o hook. Configure (nesta cópia; com --global, em todas):"
    info "      git config user.name \"<nome>\""
    info "      git config user.email \"<email>\""
  fi
fi

# ---------------------------------------------------------------------------------------------
etapa "dependências (npm ci)"
garantir_dependencias api lock || falhar "npm ci em api/ falhou" "$LOGS/npm-api.log"
garantir_dependencias web lock || falhar "npm ci em web/ falhou" "$LOGS/npm-web.log"

# ---------------------------------------------------------------------------------------------
etapa "banco (Postgres da cópia)"
LOG_BANCO="$LOGS/up-banco.log"
: >"$LOG_BANCO"
BANCO_TOCADO=1
com_progresso "subindo o Postgres e esperando o healthcheck" "$LOG_BANCO" compose up -d --wait ||
  falhar "o Postgres da cópia não subiu saudável" "$LOG_BANCO"
# A porta do host é do Docker e muda quando o container é recriado: relida a cada subida.
SAIDA_PORTA=$(compose port db 5432 2>>"$LOG_BANCO") || falhar "\`docker compose port db 5432\` falhou" "$LOG_BANCO"
PORTA_DB=${SAIDA_PORTA##*:}
eh_numero "$PORTA_DB" || falhar "porta do banco ilegível na saída de \`docker compose port db 5432\`: \"$SAIDA_PORTA\""
info "    banco em 127.0.0.1:$PORTA_DB"

# Gravado de uma vez, já completo (escrita atômica em ambiente.mjs).
gerar_ambiente() {
  node "$LIB/ambiente.mjs" gerar --porta-api "$PORTA_API" --porta-web "$PORTA_WEB" --porta-db "$PORTA_DB" >/dev/null ||
    falhar "não foi possível gravar $ESTADO/env"
}
gerar_ambiente

# ---------------------------------------------------------------------------------------------
etapa "Prisma: generate, migrate deploy e seed"
LOG_PRISMA="$LOGS/up-prisma.log"
: >"$LOG_PRISMA"
na_api "$RAIZ/api/node_modules/.bin/prisma" generate >>"$LOG_PRISMA" 2>&1 ||
  falhar "prisma generate falhou" "$LOG_PRISMA"
na_api "$RAIZ/api/node_modules/.bin/prisma" migrate deploy >>"$LOG_PRISMA" 2>&1 ||
  falhar "prisma migrate deploy falhou" "$LOG_PRISMA"
na_api "$RAIZ/api/node_modules/.bin/tsx" prisma/seed.ts >>"$LOG_PRISMA" 2>&1 ||
  falhar "a seed falhou" "$LOG_PRISMA" \
    "Se contas da seed foram removidas à mão, ./scripts/down.sh --purge recria o banco desta cópia (apaga os dados)."
info "    $(grep '^seed' "$LOG_PRISMA" | tail -n 1)"

# ---------------------------------------------------------------------------------------------
# Processos: API e worker sem watch e sem npm run; front pelo vite. Cada um pelo lançador, em
# grupo próprio, com o ambiente da cópia.
FALHA_MSG=""
FALHA_LOG=""
PORTA_TOMADA=""
LOG_SAUDE="$LOGS/up-saude.log"

porta_tomada_no_log() { grep -Eq 'EADDRINUSE|already in use' "$1" 2>/dev/null; }

# iniciar <nome> <pasta> <comando...>
iniciar() {
  local nome=$1 pasta=$2 saida st
  shift 2
  saida="$LOGS/up-iniciar-$nome.log"
  node "$LIB/processo.mjs" iniciar --nome "$nome" --cwd "$RAIZ/$pasta" --ambiente "$ESTADO/env" \
    --aguardar "$JANELA_INICIO_S" -- "$@" >/dev/null 2>"$saida"
  st=$?
  [ "$st" -ne 0 ] || return 0
  # >= 129 = 128+N: sinal no lançador (ele já encerrou o grupo ou nem lançou) ou lançador morto pelo
  # sinal. O bash só roda o próprio trap se o filho morreu pelo sinal; aqui a interrupção vale sempre.
  if [ "$st" -ge 129 ]; then
    [ ! -s "$saida" ] || sed 's/^/    /' "$saida" >&2
    exit "$st"
  fi
  # 3 = saiu dentro da janela; o lançador já recolheu o grupo e pôs o fim do log em $saida.
  FALHA_LOG=$saida
  if [ "$st" -eq 3 ]; then
    FALHA_MSG="\"$nome\" saiu logo após iniciar"
    if [ "$nome" != worker ] && porta_tomada_no_log "$saida"; then PORTA_TOMADA=$nome; fi
  else
    FALHA_MSG="não foi possível iniciar \"$nome\""
  fi
  return 1
}

# morreu <nome> <mensagem>: guarda o fim do log desta execução e vê se foi porta tomada.
morreu() {
  FALHA_LOG="$LOGS/up-fim-$1.log"
  node "$LIB/processo.mjs" log "$1" >"$FALHA_LOG" 2>&1
  FALHA_MSG=$2
  if [ "$1" != worker ] && porta_tomada_no_log "$FALHA_LOG"; then PORTA_TOMADA=$1; fi
}

# esperar_saude <nome> <rótulo> <url>: a sonda confere o processo antes e depois de cada 200 (um
# 200 de outra cópia na mesma porta, com o nosso morto, não vale).
esperar_saude() {
  local st
  info "    aguardando $2 responder em $3 (até $PRAZO_SAUDE_S s)"
  com_progresso "aguardando $2" "$LOG_SAUDE" \
    node "$LIB/saude.mjs" esperar "$3" --processo "$1" --prazo "$PRAZO_SAUDE_S"
  st=$?
  case $st in
    0) return 0 ;;
    3) morreu "$1" "\"$1\" saiu antes de responder em $3" ;;
    1) morreu "$1" "\"$1\" não respondeu 200 em $3 dentro de $PRAZO_SAUDE_S s" ;;
    *) FALHA_MSG="erro ao sondar $3" FALHA_LOG=$LOG_SAUDE ;;
  esac
  return 1
}

subir_processos() {
  FALHA_MSG=""
  FALHA_LOG=""
  PORTA_TOMADA=""
  iniciar api api "$RAIZ/api/node_modules/.bin/tsx" src/main.ts || return 1
  iniciar worker api "$RAIZ/api/node_modules/.bin/tsx" src/jobs/triage-worker.ts || return 1
  iniciar web web "$RAIZ/web/node_modules/.bin/vite" || return 1
  esperar_saude api "a API" "http://127.0.0.1:$PORTA_API/api/health" || return 1
  esperar_saude web "o front" "http://127.0.0.1:$PORTA_WEB/" || return 1
  # API e front foram conferidos pela sonda; o worker não tem porta, só o processo.
  node "$LIB/processo.mjs" vivo worker || {
    morreu worker "o worker morreu logo depois de subir"
    return 1
  }
}

etapa "API, worker e front"
: >"$LOG_SAUDE"
tentativa=1
while ! subir_processos; do
  [ -n "$PORTA_TOMADA" ] || falhar "$FALHA_MSG" "$FALHA_LOG"
  [ "$tentativa" -lt "$MAX_TENTATIVAS_PORTA" ] ||
    falhar "porta tomada por outro programa em $MAX_TENTATIVAS_PORTA tentativas seguidas" "$FALHA_LOG"
  # Recomeça os três: o front depende da porta da API e a API da origem do front.
  node "$LIB/processo.mjs" parar --todos >/dev/null || falhar "não foi possível encerrar os processos para tentar de novo"
  if [ "$PORTA_TOMADA" = api ]; then
    rotulo="da API" atual=$PORTA_API outra=$PORTA_WEB
  else
    rotulo="do front" atual=$PORTA_WEB outra=$PORTA_API
  fi
  nova=$(node "$LIB/porta.mjs" proxima $((atual + 1)) --evitar "$outra") && eh_numero "$nova" ||
    falhar "não há outra porta livre $rotulo"
  info "    porta $atual $rotulo foi tomada na corrida (outro programa ou cópia), usando $nova"
  if [ "$PORTA_TOMADA" = api ]; then PORTA_API=$nova; else PORTA_WEB=$nova; fi
  gerar_ambiente
  tentativa=$((tentativa + 1))
done

# ---------------------------------------------------------------------------------------------
URL_DB=$(node "$LIB/ambiente.mjs" obter DATABASE_URL) || URL_DB="(veja $ESTADO/env)"
ANEXOS=$(node "$LIB/ambiente.mjs" obter UPLOAD_DIR) || ANEXOS="$ESTADO/uploads"

info ""
info "Balcão no ar ($ID), em ${SECONDS} s"
info "  API:      http://localhost:$PORTA_API"
info "  Front:    http://localhost:$PORTA_WEB"
info "  Banco:    $URL_DB"
info "  Anexos:   $ANEXOS"
info "  Logs:     $LOGS"
info "  Derrubar: ./scripts/down.sh (preserva banco e anexos; --purge apaga tudo)"
info "  Contas:   admin@balcao.dev / Admin@123, agente@balcao.dev / Agente@123, cliente@balcao.dev / Cliente@123"
if [ -n "${SEM_IDENTIDADE:-}" ]; then
  info "  Aviso:    Git sem identidade: git commit para antes do hook. Configure: git config user.name \"<nome>\" e git config user.email \"<email>\""
fi
info "Cada cópia tem as suas portas: use os endereços acima, não 4000/5173 de cabeça."
exit 0
