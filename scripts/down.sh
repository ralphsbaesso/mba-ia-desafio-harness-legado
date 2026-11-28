#!/usr/bin/env bash
# Derruba a cópia: encerra API, worker e front registrados em .balcao/ e remove o container do
# banco. Por padrão preserva volume do banco, anexos, portas e logs; --purge apaga também esses.
# Spec: docs/specs/05-derrubada.md (modelo de cópia: docs/specs/03-isolamento-por-copia.md).
#
# Bash 3.2 (macOS). Só alcança o que está registrado no estado da cópia (processo.mjs confere o
# horário de início de cada PID) e o projeto do Compose dela: nunca procura processo por nome
# nem por porta.
set -u

USO='uso: ./scripts/down.sh [--purge]
Derruba esta cópia (a que contém o script): encerra API, worker e front registrados em .balcao/
e remove o container do banco. Por padrão preserva o volume do banco, os anexos, as portas
gravadas e os logs: a próxima ./scripts/up.sh continua de onde parou.
  --purge     apaga também o volume do banco e a pasta .balcao/ (anexos, logs, portas e estado)
  -h, --help  mostra este uso
Saída: 0 ok (inclusive sem nada no ar); 1 falha (trava de outra execução, processo que não
morre, Docker sem resposta); 2 opção desconhecida.'

PURGE=0
for arg in "$@"; do
  case $arg in
    --purge) PURGE=1 ;;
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
. "$(cd "$(dirname "$0")" && pwd -P)/lib/comum.sh" || exit 1
entrar_na_copia "$0" || exit 1

ID=""
ESTADO=""
LOGS=""
TEM_ESTADO=0
# Processos: nao-tocados | sem-estado | parando | parados | falha
PROC=nao-tocados
SAIDA_PROC=""
# Banco: nao-tocado | removendo | removido | docker-fora | falha
BANCO=nao-tocado
TINHA_CONTAINER=0
VOLUMES=""
# Volume no --purge, conferido depois do down -v: "" | apagado | sobrou | nao-verificado
VOLUME_PURGA=""
VOLUMES_RESTANTES=""
# .balcao/ no --purge: 0 intacta | 1 apagando | 2 apagada | 3 esvaziada, mas outra execução a recriou
APAGOU_ESTADO=0
MOTIVO_ESTADO_MANTIDO=""
SOBRA_ESTADO=""

# listar_volumes: volumes do projeto do Compose desta cópia, numa linha; código != 0 se o docker falhar.
listar_volumes() {
  local saida
  saida=$(docker volume ls -q --filter "label=com.docker.compose.project=$ID" 2>/dev/null) || return 1
  printf '%s' "$saida" | tr '\n' ' ' | sed 's/ $//'
}

# resumo <código>: o que foi encerrado, o que foi preservado (e onde) e o próximo passo. Vale
# para o fim normal, para a falha e para a interrupção: descreve as variáveis acima.
resumo() {
  local codigo=$1 diga=info n api web
  [ "$codigo" -eq 0 ] || diga=aviso
  if [ "$PROC" = nao-tocados ] && [ "$BANCO" = nao-tocado ]; then
    [ "$codigo" -eq 0 ] && return 0
    aviso "Estado: nada foi alterado (o que estava no ar continua no ar)."
    aviso "Próximo passo: corrija a causa acima e rode ./scripts/down.sh de novo."
    return 0
  fi

  $diga ""
  if [ "$codigo" -ne 0 ]; then
    $diga "Derrubada incompleta ($ID)"
  elif [ "$TINHA_CONTAINER" = 0 ] && ! printf '%s\n' "$SAIDA_PROC" | grep -q ': encerrado'; then
    # Nenhum processo vivo encerrado (sem registro, já parado ou PID alheio) e nenhum container.
    $diga "Nada estava no ar ($ID)"
  else
    $diga "Balcão derrubado ($ID)"
  fi

  case $PROC in
    sem-estado) $diga "  Processos: nenhum registrado (a cópia não tem .balcao/)" ;;
    parados)
      if [ -z "$SAIDA_PROC" ]; then
        $diga "  Processos: nenhum registrado (nada estava no ar)"
      else
        $diga "  Processos:"
        printf '%s\n' "$SAIDA_PROC" | sed 's/^/    /' | while IFS= read -r l; do $diga "$l"; done
      fi
      ;;
    parando) $diga "  Processos: encerramento interrompido; o que não saiu continua registrado em $ESTADO/processos" ;;
    falha) $diga "  Processos: NEM TODOS FORAM ENCERRADOS (veja acima); registro mantido em $ESTADO/processos" ;;
    nao-tocados) $diga "  Processos: não tocados" ;;
  esac

  case $BANCO in
    removido)
      if [ "$TINHA_CONTAINER" = 1 ]; then $diga "  Container: removido (projeto $ID)"; else $diga "  Container: não existia (projeto $ID)"; fi
      ;;
    removendo) $diga "  Container: remoção interrompida; pode ter ficado (projeto $ID)" ;;
    falha) $diga "  Container: NÃO removido, \`docker compose down\` falhou (saída acima)" ;;
    docker-fora) $diga "  Container: NÃO removido, o Docker não respondeu" ;;
    nao-tocado) $diga "  Container: não tocado" ;;
  esac

  if [ "$BANCO" = removido ] && [ "$PURGE" = 1 ]; then
    case $VOLUME_PURGA in
      apagado)
        if [ -n "$VOLUMES" ]; then $diga "  Volume:    apagado ($VOLUMES; conferido)"; else $diga "  Volume:    não existia"; fi
        ;;
      sobrou) $diga "  Volume:    NÃO apagado: ainda existe ($VOLUMES_RESTANTES)" ;;
      *) $diga "  Volume:    não verificado (a listagem de volumes falhou ou foi interrompida)" ;;
    esac
  elif [ "$BANCO" = docker-fora ]; then
    $diga "  Volume:    não verificado (Docker sem resposta)"
  elif [ -n "$VOLUMES" ]; then
    $diga "  Volume:    preservado ($VOLUMES)"
  fi

  if [ "$APAGOU_ESTADO" = 2 ]; then
    $diga "  Estado:    $ESTADO apagado (anexos, logs, portas)"
  elif [ "$APAGOU_ESTADO" = 3 ]; then
    $diga "  Estado:    $ESTADO esvaziada (anexos, logs, portas apagados), mas NÃO removida: sobrou \"${SOBRA_ESTADO:-?}\", de outra execução que começou depois"
  elif [ "$APAGOU_ESTADO" = 1 ]; then
    $diga "  Estado:    apagamento de $ESTADO interrompido; pode ter ficado pela metade"
  elif [ "$TEM_ESTADO" = 0 ]; then
    $diga "  Estado:    a cópia não tem .balcao/ (nada a preservar)"
  else
    [ -z "$MOTIVO_ESTADO_MANTIDO" ] || $diga "  Estado:    $ESTADO MANTIDO: $MOTIVO_ESTADO_MANTIDO"
    if [ -d "$ESTADO/uploads" ]; then
      n=$(ls -A "$ESTADO/uploads" 2>/dev/null | wc -l | tr -d ' ')
      $diga "  Anexos:    preservados em $ESTADO/uploads ($n arquivo(s))"
    fi
    api=$(node "$LIB/ambiente.mjs" obter PORT 2>/dev/null) || api=""
    web=$(node "$LIB/ambiente.mjs" obter WEB_PORT 2>/dev/null) || web=""
    [ -z "$api$web" ] || $diga "  Portas:    preservadas em $ESTADO/env (API ${api:-?}, front ${web:-?})"
    [ ! -d "$LOGS" ] || $diga "  Logs:      preservados em $LOGS"
  fi

  if [ "$codigo" -eq 0 ]; then
    $diga "Subir de novo: ./scripts/up.sh"
    return 0
  fi
  case $PROC in
    falha | parando)
      aviso "Próximo passo: confira com \`node scripts/lib/processo.mjs listar\` e rode ./scripts/down.sh de novo."
      ;;
    *)
      case $BANCO in
        docker-fora) aviso "Próximo passo: inicie o Docker e rode ./scripts/down.sh$([ "$PURGE" = 1 ] && printf ' --purge') de novo para remover o container." ;;
        *) aviso "Próximo passo: rode ./scripts/down.sh$([ "$PURGE" = 1 ] && printf ' --purge') de novo (é idempotente)." ;;
      esac
      ;;
  esac
}

ao_sair() {
  local codigo=$?
  # Ignorar (não restaurar): um segundo sinal não interrompe o resumo nem deixa a trava presa.
  trap '' INT TERM HUP
  case $codigo in
    129 | 130 | 143) aviso "" && aviso "Derrubada interrompida por sinal na etapa \"$ETAPA\"." ;;
  esac
  resumo "$codigo"
  repetir 5 soltar_trava >&2 || aviso "ATENÇÃO: não foi possível liberar a trava da cópia ($ESTADO/lock)"
  exit "$codigo"
}
trap ao_sair EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# ---------------------------------------------------------------------------------------------
etapa "identidade da cópia"
command -v node >/dev/null 2>&1 ||
  falhar "node não encontrado no PATH; sem ele não dá para identificar a cópia. Instale o Node.js 22 LTS (versão em .tool-versions)."
identificar_copia || falhar "não foi possível identificar a cópia (ela precisa ser um clone ou worktree Git)"
info "    $ID em $RAIZ"
[ -d "$ESTADO" ] && TEM_ESTADO=1

# ---------------------------------------------------------------------------------------------
# Sem .balcao/ não há processo registrado nem trava a pegar; pegar a trava criaria a pasta.
if [ "$TEM_ESTADO" = 1 ]; then
  etapa "trava da cópia"
  pegar_trava "scripts/down.sh" ||
    falhar "outra subida ou derrubada está em andamento nesta cópia (mensagem acima). Espere ela terminar e rode ./scripts/down.sh de novo."
fi

# ---------------------------------------------------------------------------------------------
# Docker e inventário antes de qualquer efeito: o aviso do --purge diz o que vai ser apagado. Docker
# fora do ar não impede encerrar os processos, só a remoção do container.
ERRO_DOCKER=""
if ! command -v docker >/dev/null 2>&1; then
  ERRO_DOCKER="docker não encontrado no PATH"
elif ! ERRO_DOCKER=$(docker info 2>&1 >/dev/null); then
  [ -n "$ERRO_DOCKER" ] || ERRO_DOCKER="\`docker info\` falhou sem mensagem"
else
  ERRO_DOCKER=""
  [ -z "$(compose ps -a -q 2>/dev/null)" ] || TINHA_CONTAINER=1
  VOLUMES=$(listar_volumes) || VOLUMES=""
fi

if [ "$PURGE" = 1 ]; then
  if [ -n "$ERRO_DOCKER" ]; then
    alvo_volume="volume do banco desta cópia (não verificado: Docker sem resposta)"
  elif [ -n "$VOLUMES" ]; then
    alvo_volume="volume do banco desta cópia ($VOLUMES)"
  else
    alvo_volume="volume do banco desta cópia (nenhum encontrado)"
  fi
  if [ "$TEM_ESTADO" = 0 ]; then
    alvo_estado="pasta de estado: não existe"
  elif [ -L "$ESTADO" ]; then
    alvo_estado="pasta de estado $ESTADO: é um link simbólico e NÃO será apagada"
  else
    n=$(ls -A "$ESTADO/uploads" 2>/dev/null | wc -l | tr -d ' ')
    alvo_estado="pasta de estado $ESTADO ($n anexo(s), logs e portas)"
  fi
  aviso "ATENÇÃO: --purge apaga de forma IRREVERSÍVEL: $alvo_volume; $alvo_estado."
fi

# ---------------------------------------------------------------------------------------------
etapa "encerrar API, worker e front"
if [ "$TEM_ESTADO" = 1 ]; then
  PROC=parando
  SAIDA_PROC=$(node "$LIB/processo.mjs" parar --todos 2>&1)
  ST=$?
  if [ -z "$SAIDA_PROC" ]; then
    info "    nenhum processo registrado"
  else
    printf '%s\n' "$SAIDA_PROC" | sed 's/^/    /'
  fi
  if [ "$ST" -eq 0 ]; then PROC=parados; else PROC=falha; fi
else
  PROC=sem-estado
  info "    sem .balcao/: nenhum processo registrado nesta cópia"
  # Limitação conhecida: sem o registro não há como conferir quem é da cópia, e a busca por nome
  # ou porta é proibida (spec 05, req. 7). Só orienta a conferência manual.
  info "    (se .balcao/ foi apagada com a cópia no ar, API, worker e front ficaram sem registro e"
  info "     não são alcançados; confira com: ps -o pid,pgid,args -u \"\$USER\" | grep -F \"$RAIZ/\""
  info "     a barra final evita pegar pastas de nome parecido; confira cada linha antes de encerrar)"
fi

# ---------------------------------------------------------------------------------------------
# Os processos já foram encerrados acima: Docker fora do ar não impede isso, só a remoção do container.
etapa "banco (container da cópia)"
if [ -n "$ERRO_DOCKER" ]; then
  BANCO=docker-fora
  aviso "    AVISO: o Docker não está respondendo; o container do banco ($ID) não pôde ser removido:"
  printf '%s\n' "$ERRO_DOCKER" | head -n 5 | sed 's/^/      /' >&2
else
  BANCO=removendo
  if [ "$PURGE" = 1 ]; then
    SAIDA_COMPOSE=$(compose down -v 2>&1)
  else
    SAIDA_COMPOSE=$(compose down 2>&1)
  fi
  ST=$?
  if [ "$ST" -eq 0 ]; then
    BANCO=removido
    if [ "$TINHA_CONTAINER" = 1 ]; then info "    container removido"; else info "    nenhum container da cópia"; fi
    if [ "$PURGE" = 1 ]; then
      # "Apagado" só depois de conferir com nova listagem.
      if VOLUMES_RESTANTES=$(listar_volumes); then
        if [ -z "$VOLUMES_RESTANTES" ]; then
          VOLUME_PURGA=apagado
          [ -z "$VOLUMES" ] || info "    volume apagado (conferido): $VOLUMES"
        else
          VOLUME_PURGA=sobrou
          aviso "    ERRO: o volume continua existindo depois de \`down -v\`: $VOLUMES_RESTANTES"
        fi
      else
        VOLUME_PURGA=nao-verificado
        aviso "    AVISO: \`docker volume ls\` falhou; não deu para conferir se o volume foi apagado"
      fi
    else
      [ -z "$VOLUMES" ] || info "    volume preservado: $VOLUMES"
    fi
  else
    BANCO=falha
    aviso "    ERRO: \`docker compose down\` falhou (código $ST):"
    printf '%s\n' "$SAIDA_COMPOSE" | tail -n 15 | sed 's/^/      /' >&2
  fi
fi

# ---------------------------------------------------------------------------------------------
# Só depois do volume, e só com tudo encerrado: o registro em .balcao/processos é a única forma
# de alcançar um processo que não morreu. A trava mora em .balcao/lock: apaga o resto, solta a
# trava e remove a pasta só se ficou vazia (se outra execução pegou a trava nesse meio-tempo, a
# pasta fica com a trava dela).
if [ "$PURGE" = 1 ] && [ "$TEM_ESTADO" = 1 ]; then
  etapa "apagar .balcao/ (anexos, logs, portas e estado)"
  if [ "$PROC" != parados ]; then
    MOTIVO_ESTADO_MANTIDO="há processo não encerrado, e o registro dele é a única forma de alcançá-lo"
    aviso "    $ESTADO mantida: $MOTIVO_ESTADO_MANTIDO"
  elif [ "$BANCO" != removido ]; then
    MOTIVO_ESTADO_MANTIDO="o volume do banco não foi apagado; rode --purge de novo com o Docker no ar"
    aviso "    $ESTADO mantida: $MOTIVO_ESTADO_MANTIDO"
  elif [ "$VOLUME_PURGA" = sobrou ]; then
    MOTIVO_ESTADO_MANTIDO="o volume do banco continua existindo; rode --purge de novo"
    aviso "    $ESTADO mantida: $MOTIVO_ESTADO_MANTIDO"
  elif [ -L "$ESTADO" ]; then
    # Apagar através do link apagaria o destino, que pode ser de qualquer lugar.
    MOTIVO_ESTADO_MANTIDO="é um link simbólico (para $(ls -l "$ESTADO" | sed 's/.* -> //')); o --purge não apaga o destino de um link. Apague à mão, se quiser"
    aviso "    $ESTADO mantida: $MOTIVO_ESTADO_MANTIDO"
  else
    APAGOU_ESTADO=1
    find "$ESTADO" -mindepth 1 -maxdepth 1 ! -name lock -exec rm -rf {} + ||
      falhar "não foi possível apagar o conteúdo de $ESTADO"
    soltar_trava || falhar "não foi possível liberar a trava $ESTADO/lock"
    if rmdir "$ESTADO" 2>/dev/null; then
      APAGOU_ESTADO=2
      info "    $ESTADO apagada"
    else
      # Outra execução pegou a trava (ou recriou algo) depois que esta soltou a dela.
      APAGOU_ESTADO=3
      SOBRA_ESTADO=$(ls -A "$ESTADO" 2>/dev/null | tr '\n' ' ' | sed 's/ $//')
      aviso "    $ESTADO esvaziada, mas não removida: sobrou \"${SOBRA_ESTADO:-?}\", criado por outra execução depois que esta soltou a trava"
    fi
  fi
fi

if [ "$PROC" = falha ] || [ "$BANCO" != removido ] || [ "$VOLUME_PURGA" = sobrou ]; then exit 1; fi
exit 0
