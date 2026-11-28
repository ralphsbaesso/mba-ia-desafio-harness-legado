#!/usr/bin/env bash
# Roda os gates da cópia e termina com a lista das violações, uma por linha: `<ID> <arquivo>`.
# Spec: docs/specs/06-gates-orquestrador.md.
#
# Este script só prepara (entra na cópia, garante dependências e Prisma Client) e passa a vez ao
# executor Node (scripts/gates/executar.mjs), que roda as verificações de
# scripts/gates/verificacoes.mjs e define o código de saída. Não precisa de ambiente no ar (banco,
# API, .env) nem pega a trava da cópia. Bash 3.2 (macOS).
set -u

USO='uso: ./scripts/gates.sh [--rapido]
Roda os gates desta cópia (a que contém o script) e termina com uma linha por violação,
"<ID> <arquivo>", seguida do resumo. Saída bruta de cada execução em .balcao/gates/<data-hora>-<pid>/
(a última em .balcao/gates/ultima).
  --rapido    só as verificações de tipos e de lint (tsc e ESLint: G1, G2 e o que o mesmo lint
              acusar), para o hook de pre-commit
  -h, --help  mostra este uso
Saída: 0 sem violação; 1 com violação; 2 opção desconhecida; 3 erro interno do executor
(o resultado não vale); 4 sem Node.js 22 ou mais novo no PATH (nada verificado). Cada verificação
tem prazo: a que estoura vira violação.'

RAPIDO=""
for arg in "$@"; do
  case $arg in
    --rapido) RAPIDO=--rapido ;;
    -h | --help)
      printf '%s\n' "$USO"
      exit 0
      ;;
    *)
      printf 'opção desconhecida: %s\n%s\n' "$arg" "$USO" >&2
      exit 2
      ;;
  esac
done

# shellcheck source=lib/comum.sh
source "$(cd "$(dirname "$0")" && pwd -P)/lib/comum.sh" || exit 1
entrar_na_copia "$0" || exit 1
# Sem o Node certo nada roda: recusar aqui, antes de qualquer npm ci, em vez de listar como
# violação as ferramentas que quebram.
if ! exigir_node; then
  aviso "erro: $NODE_PROBLEMA"
  aviso "Nenhuma verificação rodou (código 4): corrija o Node e rode ./scripts/gates.sh de novo."
  exit 4
fi
identificar_copia || exit 1

# Uma pasta por execução: duas rodadas simultâneas na mesma cópia não se atropelam.
EXECUCAO="$ESTADO/gates/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$EXECUCAO" || {
  aviso "erro: não foi possível criar $EXECUCAO"
  exit 1
}

etapa "dependências"
for pasta in api web; do
  garantir_dependencias "$pasta" ausente ||
    aviso "    $pasta/: npm ci falhou (log em .balcao/logs/npm-$pasta.log); as verificações de $pasta/ vão acusar"
done

# O tsc acusaria o projeto inteiro sem o Prisma Client. A cópia do schema que o generate grava
# ao lado do client diz se ele existe e corresponde ao schema atual. Não precisa de banco.
if ! cmp -s "$RAIZ/api/prisma/schema.prisma" "$RAIZ/api/node_modules/.prisma/client/schema.prisma"; then
  info "    api/: prisma generate (log em ${EXECUCAO#"$RAIZ/"}/prisma-generate.log)"
  (cd "$RAIZ/api" && ./node_modules/.bin/prisma generate) </dev/null >"$EXECUCAO/prisma-generate.log" 2>&1 ||
    aviso "    api/: prisma generate falhou; o tsc da API vai acusar"
fi

if [ -n "$RAPIDO" ]; then
  exec node "$RAIZ/scripts/gates/executar.mjs" --raiz "$RAIZ" --saidas "$EXECUCAO" --rapido
fi
exec node "$RAIZ/scripts/gates/executar.mjs" --raiz "$RAIZ" --saidas "$EXECUCAO"
