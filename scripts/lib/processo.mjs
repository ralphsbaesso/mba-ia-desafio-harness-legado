// Lançador e encerramento de processos da cópia.
//
// Cada processo é lançado num grupo próprio (spawn detached = setsid no filho, sem precisar do
// comando setsid, que não existe no macOS). O registro em .balcao/processos/<nome>.json guarda o
// PID líder (que é também o id do grupo) e o horário de início dele, lido com `ps -o lstart=`,
// que tem o mesmo formato em Linux e macOS (sem /proc).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setImmediate as proximaVolta, setTimeout as esperar } from 'node:timers/promises'
import { ehPrincipal, lerOpcoes, rodarCli, inteiro, ErroDeUso } from './cli.mjs'
import { lerAmbiente } from './ambiente.mjs'
import { descreverCopia } from './identidade.mjs'

const PRAZO_TERM_MS = 10_000
const PRAZO_KILL_MS = 5_000
// O lstart do Linux é derivado do relógio de boot e pode oscilar 1 s após ajuste de NTP ou suspensão.
const TOLERANCIA_INICIO_MS = 2_000
const LINHAS_DE_LOG = 40
// Sinais que, do início de iniciar até o fim da limpeza, só são anotados (ver iniciar).
const SINAIS_ADIADOS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT']

export class ErroRegistro extends Error {}
export class ProcessoSaiu extends Error {
  constructor(mensagem, { log, deslocamento }) {
    super(mensagem)
    this.log = log
    this.deslocamento = deslocamento
  }
}
export class InterrompidoPorSinal extends Error {
  constructor(mensagem, sinal) {
    super(mensagem)
    this.sinal = sinal
  }
}

// null = o PID não existe. Falha do próprio ps é erro: não dá para concluir nada.
export function horarioDeInicio(pid) {
  // LC_ALL=C e TZ=UTC: o lstart traz nomes de mês e dia e a hora local; sem fixar idioma e fuso,
  // a subida e a derrubada rodando com ambientes diferentes leriam horários diferentes.
  const r = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: 'C', LANG: 'C', TZ: 'UTC' },
  })
  if (r.error) throw new Error(`\`ps\` indisponível para ler o horário de início do PID ${pid}: ${r.error.message}`)
  const saida = r.stdout.trim().replace(/\s+/g, ' ')
  if (r.status === 0 && saida) return saida
  if (r.status === 1 && !saida) return null
  throw new Error(`\`ps\` falhou ao ler o horário de início do PID ${pid} (saída ${r.status}): ${r.stderr.trim()}`)
}

export function mesmoHorario(a, b) {
  // O texto vem do ps com TZ=UTC; sem o sufixo, Date.parse o leria no fuso do processo atual.
  const ta = Date.parse(`${a} UTC`)
  const tb = Date.parse(`${b} UTC`)
  if (Number.isNaN(ta) || Number.isNaN(tb)) throw new Error(`horário de início ilegível: "${a}" / "${b}"`)
  return Math.abs(ta - tb) <= TOLERANCIA_INICIO_MS
}

// Estado (coluna STAT) do processo; null = o PID não existe. Falha do próprio ps é erro.
export function estadoDoProcesso(pid) {
  const r = spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', LANG: 'C' } })
  if (r.error) throw new Error(`\`ps\` indisponível para ler o estado do PID ${pid}: ${r.error.message}`)
  const saida = r.stdout.trim()
  if (r.status === 0 && saida) return saida
  if (r.status === 1 && !saida) return null
  throw new Error(`\`ps\` falhou ao ler o estado do PID ${pid} (saída ${r.status}): ${r.stderr.trim()}`)
}

const ehZumbi = (estado) => estado.startsWith('Z')

// Estados (coluna STAT) dos membros do grupo, a partir da saída de `ps -A -o pgid=,stat=`.
export function estadosNaSaidaDoPs(saida, pgid) {
  const estados = []
  for (const linha of saida.split('\n')) {
    const [grupo, estado] = linha.trim().split(/\s+/)
    if (estado && Number(grupo) === pgid) estados.push(estado)
  }
  return estados
}

// `-A -o pgid=,stat=` vale igual em Linux e macOS (o `-g` não: no Linux é sessão). Falha do ps é erro.
export function estadosDoGrupo(pgid) {
  const r = spawnSync('ps', ['-A', '-o', 'pgid=,stat='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', LANG: 'C' } })
  if (r.error) throw new Error(`\`ps\` indisponível para ler os estados do grupo ${pgid}: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`\`ps\` falhou ao ler os estados do grupo ${pgid} (saída ${r.status}): ${r.stderr.trim()}`)
  return estadosNaSaidaDoPs(r.stdout, pgid)
}

// Dependências do sistema, trocáveis nos testes.
export const sistemaPadrao = {
  horario: horarioDeInicio,
  estado: estadoDoProcesso,
  estados: estadosDoGrupo,
  kill: (alvo, sinal) => process.kill(alvo, sinal),
}

// Zumbi (STAT começando com Z) já terminou: só espera o pai recolhê-lo, e sem init que recolha
// órfãos (container sem --init) isso pode nunca acontecer. Não conta como vivo, nem membro nem líder.
export function grupoVivo(pgid, sistema = sistemaPadrao) {
  try {
    sistema.kill(-pgid, 0)
  } catch (err) {
    if (err.code === 'ESRCH') return false
    if (err.code === 'EPERM') return true // há membro, mas de outro usuário
    throw err
  }
  return sistema.estados(pgid).some((estado) => !ehZumbi(estado))
}

function sinalizarGrupo(pgid, sinal, sistema) {
  try {
    sistema.kill(-pgid, sinal)
  } catch (err) {
    if (err.code !== 'ESRCH') throw err
  }
}

const dirRegistros = (estado) => path.join(estado, 'processos')
const arquivoRegistro = (estado, nome) => path.join(dirRegistros(estado), `${nome}.json`)

function validarNome(nome) {
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(nome ?? '')) throw new ErroDeUso(`nome de processo inválido: "${nome ?? ''}"`)
}

// Registro inválido nunca chega a um kill: pid 0, 1 ou negativo sinalizaria grupos inteiros alheios.
export function lerRegistro(estado, nome) {
  const arquivo = arquivoRegistro(estado, nome)
  let registro
  try {
    registro = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw new ErroRegistro(`registro ilegível em ${arquivo}: ${err.message}`)
  }
  if (!Number.isInteger(registro?.pid) || registro.pid <= 1) {
    throw new ErroRegistro(`registro inválido em ${arquivo}: pid ${JSON.stringify(registro?.pid)}`)
  }
  if (typeof registro.inicio !== 'string' || registro.inicio.trim() === '') {
    throw new ErroRegistro(`registro inválido em ${arquivo}: sem horário de início`)
  }
  return registro
}

export function nomesRegistrados(estado) {
  try {
    return fs
      .readdirSync(dirRegistros(estado))
      .filter((n) => n.endsWith('.json'))
      .map((n) => n.slice(0, -'.json'.length))
  } catch (err) {
    if (err.code === 'ENOENT') return []
    throw err
  }
}

function removerRegistro(estado, nome) {
  fs.rmSync(arquivoRegistro(estado, nome), { force: true })
}

// 'vivo': o líder registrado existe, é o mesmo processo (mesmo horário de início) e não é zumbi.
// 'morto': não existe ou é zumbi (filhos ainda podem estar no grupo). 'alheio': PID reutilizado.
function situacaoDoLider(registro, sistema) {
  const atual = sistema.horario(registro.pid)
  if (atual === null) return 'morto'
  if (!mesmoHorario(atual, registro.inicio)) return 'alheio'
  const estado = sistema.estado(registro.pid)
  return estado === null || ehZumbi(estado) ? 'morto' : 'vivo'
}

export function estaVivo(registro, sistema = sistemaPadrao) {
  return Boolean(registro) && situacaoDoLider(registro, sistema) === 'vivo'
}

export function trechoDoLog(log, deslocamento, linhas = LINHAS_DE_LOG) {
  let conteudo
  try {
    conteudo = fs.readFileSync(log)
  } catch (err) {
    if (err.code === 'ENOENT') return ''
    throw err
  }
  // Deslocamento em bytes. Sem ele (registro já removido), a execução atual começa no último cabeçalho.
  const inicio = Number.isInteger(deslocamento) ? deslocamento : Math.max(0, conteudo.lastIndexOf('\n=== '))
  const trecho = conteudo.subarray(inicio).toString('utf8').replace(/^\n/, '').replace(/\n$/, '')
  return trecho.split('\n').slice(-linhas).join('\n')
}

// Gravação atômica do registro (temporário + rename). É parâmetro de iniciar para os testes.
export function gravarRegistroPadrao(estado, nome, registro) {
  const temporario = `${arquivoRegistro(estado, nome)}.${process.pid}.tmp`
  try {
    fs.writeFileSync(temporario, JSON.stringify(registro, null, 2) + '\n')
    fs.renameSync(temporario, arquivoRegistro(estado, nome))
  } catch (err) {
    fs.rmSync(temporario, { force: true })
    throw err
  }
}

// O Node entrega o sinal no laço de eventos: só depois de um poll completo o tratador é chamado.
// Remover o tratador antes disso descartaria um sinal já recebido. Duas voltas garantem um poll
// qualquer que seja a fase em que se está. Os testes "sincrono" e "antes do spawn" falham sem
// nenhuma volta; a segunda é defesa (vindo da fase de poll) sem teste que a distinga da primeira.
async function entregarSinaisPendentes() {
  await proximaVolta()
  await proximaVolta()
}

export async function iniciar(opcoes) {
  // SIGINT/SIGTERM/SIGHUP/SIGQUIT entre o spawn e a gravação do registro matariam este processo
  // deixando o grupo novo sem registro, fora do alcance de qualquer parar. Do início até o fim da
  // limpeza, o sinal só é anotado (vale o primeiro; os seguintes são ignorados). Antes do spawn,
  // nada é lançado; depois, gravado o registro, o grupo é encerrado. Nos dois casos iniciar falha
  // com InterrompidoPorSinal.
  let recebido = null
  const anotar = (sinal) => {
    recebido ??= sinal
  }
  const { estado, nome, sistema = sistemaPadrao } = opcoes
  for (const sinal of SINAIS_ADIADOS) process.on(sinal, anotar)
  let registro, saiu
  try {
    ;({ registro, saiu } = await lancarERegistrar(opcoes, async () => {
      await entregarSinaisPendentes()
      return recebido
    }))
    if (!registro) throw new InterrompidoPorSinal(`"${nome}" não iniciado: ${recebido} recebido antes do lançamento`, recebido)
    await entregarSinaisPendentes()
    if (recebido) {
      try {
        await parar(estado, nome, { sistema })
      } catch (err) {
        throw new Error(`"${nome}" (PID ${registro.pid}) interrompido por ${recebido} ao iniciar e não encerrado: ${err.message}`)
      }
      throw new InterrompidoPorSinal(`"${nome}" interrompido por ${recebido} ao iniciar; grupo (PID ${registro.pid}) encerrado e registro removido`, recebido)
    }
  } finally {
    for (const sinal of SINAIS_ADIADOS) process.off(sinal, anotar)
  }
  if (opcoes.aguardarMs > 0) {
    const { aguardarMs } = opcoes
    const morreu = await Promise.race([saiu.then(() => true), esperar(aguardarMs).then(() => false)])
    if (morreu) {
      await parar(estado, nome, { sistema })
      throw new ProcessoSaiu(`"${nome}" saiu antes de ${aguardarMs / 1000} s`, { log: registro.log, deslocamento: registro.deslocamentoLog })
    }
  }
  return registro
}

// sinalAntesDoSpawn: resolve com o sinal recebido até ali (ou null); com sinal, nada é lançado e
// a resposta é { registro: null }.
async function lancarERegistrar(
  { estado, nome, comando, args = [], cwd = process.cwd(), env = process.env, sistema = sistemaPadrao, gravarRegistro = gravarRegistroPadrao },
  sinalAntesDoSpawn,
) {
  validarNome(nome)
  const anterior = lerRegistro(estado, nome)
  if (anterior) {
    const lider = situacaoDoLider(anterior, sistema)
    const noAr = lider === 'vivo' || (lider === 'morto' && grupoVivo(anterior.pid, sistema))
    if (noAr) throw new Error(`"${nome}" já está no ar (PID ${anterior.pid}); encerre antes de iniciar de novo`)
  }
  if (await sinalAntesDoSpawn()) return { registro: null }
  fs.mkdirSync(dirRegistros(estado), { recursive: true })
  fs.mkdirSync(path.join(estado, 'logs'), { recursive: true })
  const log = path.join(estado, 'logs', `${nome}.log`)
  const fd = fs.openSync(log, 'a')
  const deslocamento = fs.fstatSync(fd).size
  let filho
  try {
    fs.writeSync(fd, `\n=== ${new Date().toISOString()} iniciando: ${[comando, ...args].join(' ')}\n`)
    filho = spawn(comando, args, { cwd, env, detached: true, stdio: ['ignore', fd, fd] })
    await new Promise((resolve, reject) => {
      filho.once('spawn', resolve)
      filho.once('error', reject)
    })
  } catch (err) {
    throw new Error(`não foi possível iniciar "${nome}" (${comando}): ${err.message}`)
  } finally {
    fs.closeSync(fd)
  }
  const saiu = new Promise((resolve) => filho.once('exit', resolve))
  filho.unref()
  const pid = filho.pid

  let inicio
  try {
    inicio = sistema.horario(pid)
  } catch (err) {
    sinalizarGrupo(pid, 'SIGKILL', sistema)
    throw new Error(`"${nome}" foi encerrado logo após iniciar: ${err.message}`)
  }
  if (inicio === null) {
    // Saiu antes da leitura; algum filho que tenha deixado no grupo não pode ficar órfão.
    sinalizarGrupo(pid, 'SIGKILL', sistema)
    throw new ProcessoSaiu(`"${nome}" saiu logo após iniciar`, { log, deslocamento })
  }

  const registro = { nome, pid, inicio, comando: [comando, ...args], cwd, log, deslocamentoLog: deslocamento, iniciadoEm: new Date().toISOString() }
  try {
    await gravarRegistro(estado, nome, registro)
  } catch (err) {
    // Sem registro ninguém mais alcança o grupo: não pode ficar vivo.
    sinalizarGrupo(pid, 'SIGKILL', sistema)
    throw new Error(`não foi possível gravar o registro de "${nome}" (PID ${pid}, encerrado): ${err.message}`)
  }
  return { registro, saiu }
}

async function esperarGrupoSair(pgid, prazoMs, sistema) {
  const limite = Date.now() + prazoMs
  while (grupoVivo(pgid, sistema)) {
    if (Date.now() >= limite) return false
    await esperar(100)
  }
  return true
}

// Resultados: 'sem-registro', 'ja-parado', 'alheio' (PID reutilizado: não tocado), 'encerrado', 'forcado'.
// Registro inválido, ps com falha ou grupo que não morre: lança erro e mantém o registro.
export async function parar(estado, nome, { prazoMs = PRAZO_TERM_MS, sistema = sistemaPadrao } = {}) {
  validarNome(nome)
  const registro = lerRegistro(estado, nome)
  if (!registro) return { nome, resultado: 'sem-registro' }
  const { pid } = registro
  const lider = situacaoDoLider(registro, sistema)
  if (lider === 'alheio') {
    // PID reutilizado por processo alheio. O grupo antigo não pode estar vivo: o sistema não
    // reaproveita um PID enquanto ele ainda é id de grupo existente (POSIX).
    removerRegistro(estado, nome)
    return { nome, pid, resultado: 'alheio' }
  }
  if (lider === 'morto' && !grupoVivo(pid, sistema)) {
    removerRegistro(estado, nome)
    return { nome, pid, resultado: 'ja-parado' }
  }
  // Líder vivo e conferido, ou líder morto (ou zumbi) com filhos ainda no grupo: encerra o grupo.
  sinalizarGrupo(pid, 'SIGTERM', sistema)
  if (await esperarGrupoSair(pid, prazoMs, sistema)) {
    removerRegistro(estado, nome)
    return { nome, pid, resultado: 'encerrado' }
  }
  sinalizarGrupo(pid, 'SIGKILL', sistema)
  if (await esperarGrupoSair(pid, PRAZO_KILL_MS, sistema)) {
    removerRegistro(estado, nome)
    return { nome, pid, resultado: 'forcado' }
  }
  throw new Error(`o grupo de "${nome}" (PGID ${pid}) continua vivo mesmo após SIGKILL; registro mantido`)
}

// Um registro ruim não impede parar os demais: cada falha volta como { nome, erro }.
export async function pararTodos(estado, opcoes) {
  return Promise.all(
    nomesRegistrados(estado).map((nome) => parar(estado, nome, opcoes).catch((err) => ({ nome, erro: err.message }))),
  )
}

const DESCRICAO = {
  'sem-registro': 'sem registro, nada a fazer',
  'ja-parado': 'já estava parado; registro limpo',
  alheio: 'PID reutilizado por processo alheio; não tocado, registro limpo',
  encerrado: 'encerrado (SIGTERM)',
  forcado: 'encerrado à força (SIGKILL após o prazo)',
}

const USO = `uso: node scripts/lib/processo.mjs <subcomando> [--dir <pasta>]
  iniciar --nome <nome> [--cwd <pasta>] [--ambiente <env>] [--aguardar <s>] -- <comando> [args...]
      lança em grupo próprio, log em <raiz>/.balcao/logs/<nome>.log; imprime o PID.
      Com --aguardar, só termina com 0 se o processo continuar vivo ao fim da janela.
  parar <nome>... | --todos [--prazo <s>]
      SIGTERM no grupo, SIGKILL no que sobrar após o prazo (padrão 10 s)
  vivo <nome>                saída 0 se o processo registrado está vivo, 1 se não
  log <nome> [--linhas N]    imprime o fim do log da execução atual (padrão 40 linhas)
  listar                     imprime os registros em JSON, com o campo "vivo"
A cópia é a que contém o diretório atual, ou --dir. iniciar e parar pressupõem que quem chama
tem a trava da cópia (scripts/lib/trava.mjs).
Saída: 0 ok; 1 (vivo) não está vivo; 2 erro (uso inválido, registro inválido, ps indisponível,
grupo que não morre; em parar, os demais são parados antes); 3 (iniciar) o processo saiu logo
após iniciar ou dentro da janela de --aguardar: o fim do log desta execução vai para o stderr;
128+N (iniciar) sinal N (SIGHUP 129, SIGINT 130, SIGQUIT 131, SIGTERM 143) chegou durante o
lançamento: nada foi lançado, ou o grupo foi encerrado e o registro removido.`

async function principal(args) {
  const { values, positionals } = lerOpcoes(args, {
    dir: { type: 'string' },
    nome: { type: 'string' },
    cwd: { type: 'string' },
    ambiente: { type: 'string' },
    aguardar: { type: 'string' },
    todos: { type: 'boolean' },
    prazo: { type: 'string' },
    linhas: { type: 'string' },
  })
  const [sub, ...resto] = positionals
  const subcomandos = ['iniciar', 'parar', 'vivo', 'log', 'listar']
  if (!subcomandos.includes(sub)) throw new ErroDeUso(sub ? `subcomando desconhecido: ${sub}` : 'falta o subcomando')
  const estado = descreverCopia(values.dir ?? process.cwd()).estado

  if (sub === 'iniciar') {
    if (resto.length === 0) throw new ErroDeUso('falta o comando depois de --')
    const aguardarMs = values.aguardar ? inteiro(values.aguardar, '--aguardar', 1, 3600) * 1000 : 0
    const env = { ...process.env, ...(values.ambiente ? lerAmbiente(path.resolve(values.ambiente)) : {}) }
    try {
      const registro = await iniciar({
        estado,
        nome: values.nome,
        comando: resto[0],
        args: resto.slice(1),
        cwd: path.resolve(values.cwd ?? process.cwd()),
        env,
        aguardarMs,
      })
      console.log(registro.pid)
      console.error(`${registro.nome} iniciado (PID ${registro.pid}); log em ${registro.log}`)
      return 0
    } catch (err) {
      if (err instanceof InterrompidoPorSinal) {
        console.error(`erro: ${err.message}`)
        return 128 + os.constants.signals[err.sinal]
      }
      if (!(err instanceof ProcessoSaiu)) throw err
      console.error(`erro: ${err.message}. Fim do log (${err.log}):`)
      console.error(trechoDoLog(err.log, err.deslocamento))
      return 3
    }
  }
  if (sub === 'parar') {
    const prazoMs = values.prazo ? inteiro(values.prazo, '--prazo', 1, 3600) * 1000 : undefined
    let resultados
    if (values.todos) resultados = await pararTodos(estado, { prazoMs })
    else if (resto.length > 0) {
      resto.forEach(validarNome)
      resultados = await Promise.all(resto.map((n) => parar(estado, n, { prazoMs }).catch((err) => ({ nome: n, erro: err.message }))))
    } else throw new ErroDeUso('informe os nomes ou --todos')
    for (const r of resultados) {
      if (r.erro) console.error(`erro: ${r.nome}: ${r.erro}`)
      else console.log(`${r.nome}${r.pid ? ` (PID ${r.pid})` : ''}: ${DESCRICAO[r.resultado]}`)
    }
    return resultados.some((r) => r.erro) ? 2 : 0
  }
  if (sub === 'vivo') {
    validarNome(resto[0])
    return estaVivo(lerRegistro(estado, resto[0])) ? 0 : 1
  }
  if (sub === 'log') {
    validarNome(resto[0])
    const linhas = values.linhas ? inteiro(values.linhas, '--linhas', 1, 100_000) : undefined
    let deslocamento
    try {
      deslocamento = lerRegistro(estado, resto[0])?.deslocamentoLog
    } catch {
      deslocamento = undefined // registro ruim: o cabeçalho no log ainda delimita a execução
    }
    const trecho = trechoDoLog(path.join(estado, 'logs', `${resto[0]}.log`), deslocamento, linhas)
    if (trecho) console.log(trecho)
    return 0
  }
  let falhou = false
  const lista = []
  for (const nome of nomesRegistrados(estado)) {
    try {
      const r = lerRegistro(estado, nome)
      if (r) lista.push({ ...r, vivo: estaVivo(r) })
    } catch (err) {
      console.error(`erro: ${nome}: ${err.message}`)
      falhou = true
    }
  }
  console.log(JSON.stringify(lista, null, 2))
  return falhou ? 2 : 0
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
