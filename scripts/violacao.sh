#!/usr/bin/env bash
# Planta e remove o exemplo de violação de uma regra própria (R1 a R6), guardado em
# gates/violacoes/<exemplo>/ no formato do kit-gates/ (manifesto + arquivos/<caminho>.modelo).
# Spec: docs/specs/09-regras-proprias.md; regras em docs/gates.md.
#
# Todo exemplo cria arquivo NOVO, nunca edita arquivo versionado. `aplicar` recusa se algum destino
# já existe; `desfazer` apaga só o arquivo idêntico ao modelo e as pastas que o `aplicar` criou
# (anotadas em .balcao/violacoes/<ID>.pastas), deixando o `git status` como estava.
# Bash 3.2 (macOS). Não precisa de node, git nem ambiente no ar.
set -u

USO='uso: ./scripts/violacao.sh <ID> aplicar|desfazer
Planta (aplicar) ou remove (desfazer) o exemplo de violação da regra própria <ID> nesta cópia
(a que contém o script). Depois de aplicar, ./scripts/gates.sh falha com a linha "<ID> <arquivo>".
  aplicar     copia os modelos para o destino; recusa, sem tocar em nada, se algum destino já existe
  desfazer    apaga os arquivos que o exemplo criou (só se iguais ao modelo) e as pastas que ficaram vazias
  -h, --help  mostra este uso e a lista de exemplos
Saída: 0 ok; 1 recusado ou falha; 2 uso errado (ID ou ação desconhecidos).'

# shellcheck source=lib/comum.sh
. "$(cd "$(dirname "$0")" && pwd -P)/lib/comum.sh" || exit 1
entrar_na_copia "$0" || exit 1
RAIZ=$PASTA_DA_COPIA
EXEMPLOS="$RAIZ/gates/violacoes"
ANOTACOES="$RAIZ/.balcao/violacoes"

campo() { grep -E "^$1=" "$2" | head -1 | cut -d= -f2- | tr -d '\r'; }

listar_exemplos() {
  local d
  info "Exemplos (gates/violacoes/):"
  for d in "$EXEMPLOS"/*/; do
    [ -f "${d}manifesto" ] || continue
    info "  $(campo regra "${d}manifesto")  $(basename "$d")  -> cria $(campo cita "${d}manifesto")"
  done
}

uso() {
  info "$USO"
  info ""
  listar_exemplos
}

case "${1:-}" in
  -h | --help)
    uso
    exit 0
    ;;
  '')
    uso
    exit 2
    ;;
esac
if [ $# -ne 2 ]; then
  aviso "erro: são dois argumentos, o ID e a ação"
  uso >&2
  exit 2
fi

ID=$(printf '%s' "$1" | tr '[:lower:]' '[:upper:]')
ACAO=$2
case $ACAO in
  aplicar | desfazer) ;;
  *)
    aviso "erro: ação desconhecida: $ACAO (use aplicar ou desfazer)"
    exit 2
    ;;
esac

PASTA=""
for d in "$EXEMPLOS"/*/; do
  [ -f "${d}manifesto" ] || continue
  if [ "$(campo regra "${d}manifesto")" = "$ID" ]; then
    PASTA=${d%/}
    break
  fi
done
if [ -z "$PASTA" ]; then
  aviso "erro: não há exemplo de violação para a regra \"$1\""
  listar_exemplos >&2
  exit 2
fi

# Modelos, relativos a <exemplo>/arquivos/ (um por linha; sem espaço nos caminhos).
MODELOS=$(cd "$PASTA/arquivos" 2>/dev/null && find . -type f -name '*.modelo' | sed 's|^\./||' | LC_ALL=C sort)
if [ -z "$MODELOS" ]; then
  aviso "erro: $PASTA não tem arquivos/*.modelo"
  exit 1
fi
ANOTACAO="$ANOTACOES/$ID.pastas"

desfazer() {
  local rel dest p mantidos=0 removidos=0
  for rel in $MODELOS; do
    dest="$RAIZ/${rel%.modelo}"
    [ -e "$dest" ] || [ -L "$dest" ] || continue
    if [ -f "$dest" ] && [ ! -L "$dest" ] && cmp -s "$PASTA/arquivos/$rel" "$dest"; then
      if rm -f "$dest" && [ ! -e "$dest" ]; then
        removidos=$((removidos + 1))
        info "    removido ${rel%.modelo}"
      else
        aviso "    mantido ${rel%.modelo}: não foi possível apagá-lo (permissão?); apague à mão"
        mantidos=$((mantidos + 1))
      fi
    else
      aviso "    mantido ${rel%.modelo}: difere do modelo (não foi criado por este exemplo, ou foi editado); confira e apague à mão"
      mantidos=$((mantidos + 1))
    fi
  done
  if [ -f "$ANOTACAO" ]; then
    # Só as pastas que o aplicar criou, e só se ficaram vazias. A anotação só sai quando nada ficou
    # para trás: um desfazer seguinte ainda precisa saber quais pastas são do exemplo.
    while IFS= read -r p; do
      [ -n "$p" ] && [ -d "$p" ] && find "$p" -depth -type d -empty -delete 2>/dev/null
    done <"$ANOTACAO"
    if [ "$mantidos" -eq 0 ]; then
      rm -f "$ANOTACAO"
      rmdir "$ANOTACOES" 2>/dev/null
    fi
  else
    # Sem a anotação (.balcao/ apagada entre aplicar e desfazer): sobe a partir de cada destino
    # apagando pasta vazia. Pasta vazia não aparece no git status; o risco é só levar junto uma
    # pasta vazia que já existia.
    for rel in $MODELOS; do
      p=$(dirname "$RAIZ/${rel%.modelo}")
      while [ "$p" != "$RAIZ" ] && rmdir "$p" 2>/dev/null; do p=$(dirname "$p"); done
    done
  fi
  [ "$removidos" -gt 0 ] || [ "$mantidos" -gt 0 ] || info "    nada a desfazer: o exemplo $ID não está aplicado"
  [ "$mantidos" -eq 0 ]
}

if [ "$ACAO" = desfazer ]; then
  info "==> desfazendo o exemplo $ID ($(basename "$PASTA"))"
  desfazer || exit 1
  exit 0
fi

info "==> aplicando o exemplo $ID ($(basename "$PASTA"))"
RECUSA=0
for rel in $MODELOS; do
  dest="$RAIZ/${rel%.modelo}"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    aviso "recusado: ${rel%.modelo} já existe (exemplo já aplicado, ou arquivo seu no caminho). Nada foi alterado."
    RECUSA=1
  fi
done
[ "$RECUSA" -eq 0 ] || exit 1

mkdir -p "$ANOTACOES" && : >"$ANOTACAO" || {
  aviso "erro: não foi possível anotar as pastas criadas em $ANOTACAO"
  exit 1
}
for rel in $MODELOS; do
  dest="$RAIZ/${rel%.modelo}"
  d=$(dirname "$dest")
  novo=""
  while [ ! -d "$d" ]; do
    novo=$d
    d=$(dirname "$d")
  done
  [ -z "$novo" ] || printf '%s\n' "$novo" >>"$ANOTACAO"
  if ! { mkdir -p "$(dirname "$dest")" && cp "$PASTA/arquivos/$rel" "$dest"; }; then
    aviso "erro: não foi possível criar ${rel%.modelo}; desfazendo o que já foi criado"
    desfazer
    exit 1
  fi
  info "    criado ${rel%.modelo}"
done
info "Agora ./scripts/gates.sh deve falhar com a linha \"$ID $(campo cita "$PASTA/manifesto")\"."
info "Junto dela podem sair outras linhas do mesmo arquivo (G10, por ser arquivo novo sem uso; G1 no"
info "exemplo da R3): a que importa é a da regra $ID. Aplique um exemplo por vez."
info "Para desfazer: ./scripts/violacao.sh $ID desfazer"
