// Trava da cópia: pasta .balcao/lock com o arquivo `dono` (PID e horário de início) dentro.
// A pasta é montada ao lado e entra no lugar com rename, que é atômico: não existe trava
// legítima sem dono. Trava cujo dono morreu é removida.
import fs from 'node:fs'
import path from 'node:path'
import { ehPrincipal, lerOpcoes, rodarCli, inteiro, ErroDeUso } from './cli.mjs'
import { descreverCopia } from './identidade.mjs'
import { horarioDeInicio, mesmoHorario } from './processo.mjs'

// Pasta lock sem dono só aparece por intervenção manual ou sobra de versão antiga; o prazo evita
// apagar algo que alguém esteja mexendo agora.
const IDADE_LIXO_SEM_DONO_MS = 30_000

export class TravaOcupada extends Error {}

const dirTrava = (estado) => path.join(estado, 'lock')
const arquivoDono = (dir) => path.join(dir, 'dono')

function lerDono(dir) {
  try {
    const dono = JSON.parse(fs.readFileSync(arquivoDono(dir), 'utf8'))
    return Number.isInteger(dono?.pid) && dono.pid > 1 && typeof dono.inicio === 'string' ? dono : null
  } catch {
    return null
  }
}

// Leitura inconclusiva (ps com falha, horário ilegível) conta como ocupada, nunca como abandonada.
function travaAbandonada(dir, dono, horario) {
  if (!dono) {
    try {
      return Date.now() - fs.statSync(dir).mtimeMs > IDADE_LIXO_SEM_DONO_MS
    } catch {
      return false
    }
  }
  try {
    const atual = horario(dono.pid)
    return atual === null || !mesmoHorario(atual, dono.inicio)
  } catch {
    return false
  }
}

function descreverDono(dono) {
  if (!dono) return 'pasta de trava sem dono legível'
  return `PID ${dono.pid}${dono.rotulo ? ` (${dono.rotulo})` : ''}, desde ${dono.criadaEm}`
}

// Renomeia antes de apagar e confere o dono: se outra execução já trocou a trava morta por uma
// nova nesse meio-tempo, a nova volta para o lugar.
function removerTravaMorta(dir, donoVisto) {
  const lixo = `${dir}.morta-${process.pid}-${Date.now()}`
  try {
    fs.renameSync(dir, lixo)
  } catch (err) {
    if (err.code === 'ENOENT') return
    throw err
  }
  const dono = lerDono(lixo)
  if (donoVisto && (dono?.pid !== donoVisto.pid || dono?.inicio !== donoVisto.inicio)) {
    try {
      fs.renameSync(lixo, dir)
      return
    } catch {
      // uma terceira trava já ocupa o lugar; ela vale
    }
  }
  fs.rmSync(lixo, { recursive: true, force: true })
}

export function adquirirTrava(estado, { pid = process.pid, rotulo = '', horario = horarioDeInicio } = {}) {
  const inicio = horario(pid)
  if (!inicio) throw new Error(`o processo ${pid}, dono pedido para a trava, não existe`)
  fs.mkdirSync(estado, { recursive: true })
  const dir = dirTrava(estado)
  const dono = { pid, inicio, rotulo, criadaEm: new Date().toISOString() }
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    if (fs.existsSync(dir)) {
      const atual = lerDono(dir)
      if (!travaAbandonada(dir, atual, horario)) {
        throw new TravaOcupada(
          `outra execução já está em andamento nesta cópia (${descreverDono(atual)}). Espere ela terminar. Trava: ${dir}`,
        )
      }
      removerTravaMorta(dir, atual)
      continue
    }
    const nova = `${dir}.nova-${process.pid}-${Date.now()}`
    fs.mkdirSync(nova)
    fs.writeFileSync(arquivoDono(nova), JSON.stringify(dono) + '\n')
    try {
      // Destino com conteúdo (outra trava, sempre com dono) faz o rename falhar.
      fs.renameSync(nova, dir)
      return dono
    } catch (err) {
      fs.rmSync(nova, { recursive: true, force: true })
      if (!['EEXIST', 'ENOTEMPTY', 'EISDIR'].includes(err.code)) throw err
    }
  }
  throw new TravaOcupada(`não foi possível pegar a trava ${dir}: outra execução a recriou várias vezes`)
}

// Idempotente: sem trava, não faz nada. Só o dono libera; dono ausente ou ilegível = não é minha.
export function liberarTrava(estado, { pid = process.pid } = {}) {
  const dir = dirTrava(estado)
  if (!fs.existsSync(dir)) return false
  const dono = lerDono(dir)
  if (!dono || dono.pid !== pid) {
    throw new TravaOcupada(`a trava não pertence ao PID ${pid} (${descreverDono(dono)}); não foi liberada. Trava: ${dir}`)
  }
  fs.rmSync(dir, { recursive: true, force: true })
  return true
}

const USO = `uso: node scripts/lib/trava.mjs <adquirir|liberar> [--pid N] [--rotulo texto] [--dir <pasta>]
  adquirir   pega a trava <raiz>/.balcao/lock em nome de --pid
  liberar    solta a trava, se for de --pid (sem trava: nada a fazer)
Passe --pid $$ (o script bash); sem ele, o dono é o processo que chamou o node.
A cópia é a que contém o diretório atual, ou --dir.
Saída: 0 ok; 1 trava de outra execução viva (ou não é do --pid, ao liberar); 2 erro.`

function principal(args) {
  const { values, positionals } = lerOpcoes(args, {
    dir: { type: 'string' },
    pid: { type: 'string' },
    rotulo: { type: 'string' },
  })
  const sub = positionals[0]
  if (sub !== 'adquirir' && sub !== 'liberar') {
    throw new ErroDeUso(sub ? `subcomando desconhecido: ${sub}` : 'falta o subcomando')
  }
  const estado = descreverCopia(values.dir ?? process.cwd()).estado
  // O CLI termina logo; o dono de verdade é quem o chamou.
  const pid = values.pid ? inteiro(values.pid, '--pid', 2, 2 ** 31 - 1) : process.ppid
  try {
    if (sub === 'adquirir') adquirirTrava(estado, { pid, rotulo: values.rotulo ?? '' })
    else liberarTrava(estado, { pid })
    return 0
  } catch (err) {
    if (!(err instanceof TravaOcupada)) throw err
    console.error(`erro: ${err.message}`)
    return 1
  }
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
