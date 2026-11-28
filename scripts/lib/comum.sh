# Infraestrutura bash comum a scripts/up.sh, scripts/down.sh e scripts/gates.sh. Uso:
#   source "$(cd "$(dirname "$0")" && pwd -P)/lib/comum.sh"
#   entrar_na_copia "$0" || exit 1     # antes de qualquer `node` (asdf)
#   identificar_copia || exit 1        # RAIZ, ID, ESTADO, LOGS
# Bash 3.2 (macOS): sem mapfile, sem array associativo, sem ${var,,}. As funções devolvem
# código != 0 em vez de sair: quem chama decide a mensagem e a limpeza.
#
# Contrato compartilhado (não mude sem mudar os três scripts): o marcador do lock instalado em
# <pasta>/node_modules/.balcao-package-lock.json e as variáveis LIB, RAIZ, ID, ESTADO, LOGS.

info() { printf '%s\n' "$*"; }
aviso() { printf '%s\n' "$*" >&2; }

eh_numero() {
  case "${1:-}" in
    '' | *[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}

# entrar_na_copia <caminho do script em scripts/>: vai para a pasta pai de scripts/ e define LIB.
# O node do asdf só funciona dentro de uma pasta com .tool-versions; por isso vem antes de tudo.
entrar_na_copia() {
  local dir_scripts
  dir_scripts=$(cd "$(dirname "$1")" && pwd -P) || return 1
  LIB="$dir_scripts/lib"
  cd "$dir_scripts/.." || return 1
}

# identificar_copia: define RAIZ (caminho real da raiz), ID (projeto do Compose), ESTADO e LOGS,
# e entra na raiz. Pressupõe entrar_na_copia e o node no PATH.
identificar_copia() {
  RAIZ=$(node "$LIB/identidade.mjs" raiz) || return 1
  ID=$(node "$LIB/identidade.mjs" id) || return 1
  cd "$RAIZ" || return 1
  ESTADO="$RAIZ/.balcao"
  LOGS="$ESTADO/logs"
}

# Toda chamada ao Compose da cópia: sem -p o projeto vira o nome da pasta; sem -f, rodar de uma
# subpasta procuraria o compose no lugar errado.
compose() { docker compose -p "$ID" -f "$RAIZ/docker-compose.yml" "$@"; }

# Trava da cópia em nome deste shell ($$). TRAVA_MINHA diz se há trava a liberar.
TRAVA_MINHA=0
pegar_trava() {
  node "$LIB/trava.mjs" adquirir --pid $$ --rotulo "$1" || return 1
  TRAVA_MINHA=1
}
soltar_trava() {
  [ "$TRAVA_MINHA" = 1 ] || return 0
  node "$LIB/trava.mjs" liberar --pid $$ || return 1
  TRAVA_MINHA=0
}

# com_progresso <descrição> <log> <comando...>: roda o comando em primeiro plano, saída
# acrescentada ao log, e imprime "ainda em andamento" a cada 15 s. O relógio roda num subshell
# que morre sozinho se este shell morrer; _PROGRESSO_PID permite matá-lo numa limpeza.
_PROGRESSO_PID=""
com_progresso() {
  local descricao=$1 log=$2 pai=$$ st
  shift 2
  (
    n=0
    while sleep 1; do
      kill -0 "$pai" 2>/dev/null || exit 0
      n=$((n + 1))
      [ $((n % 15)) -eq 0 ] && printf '      ainda em andamento: %s (%s s)...\n' "$descricao" "$n"
    done
  ) &
  _PROGRESSO_PID=$!
  "$@" >>"$log" 2>&1
  st=$?
  parar_progresso
  return "$st"
}
parar_progresso() {
  [ -n "$_PROGRESSO_PID" ] || return 0
  # Sem wait: o subshell só atende o sinal ao fim do `sleep 1` em curso, e esperar por ele
  # somaria até 1 s a cada etapa.
  kill "$_PROGRESSO_PID" 2>/dev/null
  _PROGRESSO_PID=""
}

# garantir_dependencias <pasta> <modo>: npm ci (nunca npm install) em <pasta>/.
#   modo "lock":    instala quando node_modules falta ou o lock mudou desde a última instalação (subida);
#   modo "ausente": instala só quando node_modules falta (gates).
# Qualquer instalação grava o marcador do lock. Ele é apagado antes do npm ci: uma instalação
# que quebra no meio nunca parece "em dia". Log em $LOGS/npm-<pasta>.log.
garantir_dependencias() {
  local pasta=$1 modo=$2 dir marcador log
  dir="$RAIZ/$pasta"
  marcador="$dir/node_modules/.balcao-package-lock.json"
  log="$LOGS/npm-$pasta.log"
  if [ -d "$dir/node_modules" ]; then
    if [ "$modo" = ausente ] || cmp -s "$dir/package-lock.json" "$marcador"; then
      info "    $pasta/: dependências em dia"
      return 0
    fi
  fi
  mkdir -p "$LOGS" || return 1
  info "    $pasta/: npm ci (log em $log)"
  rm -f "$marcador"
  : >"$log"
  com_progresso "npm ci em $pasta/" "$log" sh -c 'cd "$1" && npm ci --no-audit --no-fund' sh "$dir" || return 1
  cp "$dir/package-lock.json" "$marcador"
}

# na_api <comando...>: roda em api/ com o ambiente da cópia (.balcao/env). Um api/.env antigo
# não vale: variável exportada tem precedência.
na_api() {
  (cd "$RAIZ/api" && node "$LIB/ambiente.mjs" executar -- "$@")
}
