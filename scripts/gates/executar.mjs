// Executor dos gates, chamado por scripts/gates.sh depois de garantir dependências e Prisma Client.
//   node scripts/gates/executar.mjs --raiz <raiz> --saidas <pasta da execução> [--rapido]
// Roda as verificações de verificacoes.mjs em paralelo (todas, mesmo quando uma falha), cada uma
// com prazo, passa a saída de cada uma ao seu coletor e imprime: o detalhe de cada violação, o
// bloco final (uma linha `<ID> <arquivo>` por violação, ordenada e sem repetição) e o resumo.
// Saída: 0 sem violação; 1 com violação; 3 erro interno do executor (o resultado não vale).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { limpar, listarFontes } from './comum.mjs'
import { VERIFICACOES } from './verificacoes.mjs'

const PRAZO_PADRAO = 300 // segundos
const ESPERA_KILL = 5000 // ms entre o SIGTERM e o SIGKILL do grupo
const IDADE_LIMPEZA = 60 * 60 * 1000 // pastas de execução mais velhas que isso são apagadas
const PASTA_EXECUCAO = /^\d{8}-\d{6}-\d+$/
const ERRO_INTERNO = 3

function aviso(texto) {
  process.stderr.write(`${texto}\n`)
}

function lerSeExistir(arquivo) {
  try {
    return fs.readFileSync(arquivo, 'utf8')
  } catch {
    return null
  }
}

// listarFontes (a listagem da guarda de cobertura) mora em comum.mjs, porque os verificadores R3 e R4
// também a usam e não podem importar este módulo (ele é o principal, com await no topo).
export { listarFontes }

// Bloco final: `<ID> <arquivo>`, sem repetição, em ordem de bytes (igual a LC_ALL=C sort -u).
export function consolidar(registros) {
  const linhas = [...new Set(registros.map((r) => `${r.id} ${r.arquivo}`))]
  return linhas.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

export function resumo(linhas) {
  const porId = new Map()
  for (const l of linhas) {
    const id = l.split(' ')[0]
    porId.set(id, (porId.get(id) ?? 0) + 1)
  }
  return [...porId].map(([id, n]) => `${id}: ${n}`).join(', ')
}

// Grupos de processo em andamento (cada comando roda no seu, para levar junto os netos).
const filhos = new Set()

function matarGrupo(filho, sinal) {
  try {
    process.kill(-filho.pid, sinal)
  } catch {
    // grupo já terminou
  }
}

export function matarTodos() {
  for (const f of filhos) matarGrupo(f, 'SIGKILL')
}

// Roda o comando da verificação no seu grupo, com prazo. Resolve com o código de saída e
// `prazoEsgotado` quando foi preciso encerrá-lo.
export function rodar(v, raiz, saidas) {
  const log = path.join(saidas, `${v.nome}.log`)
  const json = path.join(saidas, `${v.nome}.json`)
  const [cmd, ...args] = v.comando.map((a) => a.replaceAll('{saida}', json))
  const prazo = (v.prazo ?? PRAZO_PADRAO) * 1000
  const fd = fs.openSync(log, 'w')
  return new Promise((resolve) => {
    const filho = spawn(cmd, args, { cwd: path.join(raiz, v.projeto), stdio: ['ignore', fd, fd], detached: true })
    filhos.add(filho)
    let fim = false
    let prazoEsgotado = false
    let ultimato = null
    const relogio = setTimeout(() => {
      prazoEsgotado = true
      matarGrupo(filho, 'SIGTERM')
      ultimato = setTimeout(() => matarGrupo(filho, 'SIGKILL'), ESPERA_KILL)
    }, prazo)
    const terminar = (codigo) => {
      if (fim) return
      fim = true
      clearTimeout(relogio)
      if (prazoEsgotado) {
        // O líder saiu, mas um neto pode ter ignorado o SIGTERM: o grupo leva SIGKILL agora.
        clearTimeout(ultimato)
        matarGrupo(filho, 'SIGKILL')
      }
      filhos.delete(filho)
      fs.closeSync(fd)
      resolve({ codigo, log, json, prazoEsgotado, prazo: prazo / 1000 })
    }
    filho.on('error', (e) => {
      fs.appendFileSync(log, `\nnão foi possível executar ${cmd}: ${e.message}\n`)
      terminar(127)
    })
    filho.on('close', (codigo, sinal) => terminar(codigo ?? (sinal ? 128 : 127)))
  })
}

function registroValido(r) {
  return r && typeof r.id === 'string' && r.id !== '' && typeof r.arquivo === 'string' && r.arquivo !== '' && typeof r.detalhe === 'string'
}

const carregarColetor = (nome) => import(new URL(`./${nome}.mjs`, import.meta.url))

const PRAZO_COLETOR = 30_000 // ms para carregar e rodar um coletor

class ColetorSemResposta extends Error {}

// Corre a promessa contra um prazo. O timer também mantém o laço de eventos vivo: um import que
// nunca resolve (import circular com este módulo, que tem await no topo, por exemplo) não derruba o
// processo com código 13 sem lista; vira violação.
function comPrazo(promessa, ms) {
  let relogio
  const estouro = new Promise((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new ColetorSemResposta()), ms)
  })
  return Promise.race([promessa, estouro]).finally(() => clearTimeout(relogio))
}

// Converte a execução em registros. Prazo esgotado, coletor que não responde, que quebra ou que
// devolve algo fora do contrato: uma violação por ID da verificação, no arquivo de config. Nunca some.
// Aviso de coletor (`entrada.avisar(texto)`, ex.: a R7 em clone raso) vai para `avisos`: aparece na
// saída e não reprova.
export async function coletarUma(v, raiz, execucao, carregar = carregarColetor, prazoColetor = PRAZO_COLETOR, avisos = []) {
  const falha = (detalhe) => v.ids.map((id) => ({ id, arquivo: v.config, detalhe }))
  if (execucao.prazoEsgotado) {
    return falha(`não executou: prazo esgotado (${execucao.prazo} s); o comando foi encerrado. Veja ${path.basename(execucao.log)}`)
  }
  try {
    const registros = await comPrazo(
      (async () => {
        const { coletar } = await carregar(v.coletor)
        const { fontes, quebrados } = listarFontes(raiz, v.cobre, v.extensoes)
        return coletar({
          raiz,
          projeto: v.projeto,
          ids: v.ids,
          config: v.config,
          codigo: execucao.codigo,
          saida: lerSeExistir(execucao.json),
          log: lerSeExistir(execucao.log) ?? '',
          fontes,
          quebrados,
          opcoes: v.opcoes ?? {},
          avisar: (texto) => avisos.push(limpar(texto)),
        })
      })(),
      prazoColetor,
    )
    if (!Array.isArray(registros) || !registros.every(registroValido)) {
      return falha(`coletor ${v.coletor} devolveu registros fora do contrato { id, arquivo, detalhe }`)
    }
    return registros
  } catch (e) {
    if (e instanceof ColetorSemResposta) {
      return falha(`coletor ${v.coletor} não respondeu em ${prazoColetor / 1000} s (import pendurado ou circular?); o resultado desta verificação não vale`)
    }
    return falha(`coletor ${v.coletor} quebrou: ${String(e?.message ?? e).split('\n')[0]}`)
  }
}

// .balcao/gates/ultima aponta para esta execução (link; sem link, ultima.txt com o caminho).
function apontarUltima(saidas) {
  const base = path.dirname(saidas)
  try {
    const tmp = path.join(base, `.ultima-${process.pid}`)
    fs.rmSync(tmp, { force: true })
    fs.symlinkSync(path.basename(saidas), tmp)
    fs.renameSync(tmp, path.join(base, 'ultima'))
  } catch (e) {
    try {
      fs.writeFileSync(path.join(base, 'ultima.txt'), `${saidas}\n`)
      aviso(`aviso: sem link .balcao/gates/ultima (${e.message}); caminho gravado em .balcao/gates/ultima.txt`)
    } catch (e2) {
      aviso(`aviso: não foi possível registrar a última execução: ${e2.message}`)
    }
  }
}

// Apaga as pastas de execução com mais de IDADE_LIMPEZA. Uma execução em andamento tem no máximo
// o prazo da sua verificação mais longa (15 min), então nunca é apagada.
function limparAntigas(saidas) {
  const base = path.dirname(saidas)
  let nomes
  try {
    nomes = fs.readdirSync(base)
  } catch (e) {
    aviso(`aviso: limpeza de .balcao/gates não pôde listar a pasta: ${e.message}`)
    return
  }
  const limite = Date.now() - IDADE_LIMPEZA
  for (const n of nomes) {
    if (!PASTA_EXECUCAO.test(n) || n === path.basename(saidas)) continue
    const pasta = path.join(base, n)
    try {
      if (fs.statSync(pasta).mtimeMs < limite) fs.rmSync(pasta, { recursive: true, force: true })
    } catch (e) {
      aviso(`aviso: não foi possível apagar a execução antiga ${n}: ${e.message}`)
    }
  }
}

async function principal(a) {
  const raiz = path.resolve(a.raiz)
  const saidas = path.resolve(a.saidas)
  const relSaidas = path.relative(raiz, saidas)
  fs.mkdirSync(saidas, { recursive: true })

  const escolhidas = VERIFICACOES.filter((v) => !a.rapido || v.rapido)
  console.log(a.rapido ? '==> gates (modo rápido: tipos e lint)' : '==> gates')
  for (const v of escolhidas) console.log(`    ${v.nome} (${v.ids.join(', ')})`)

  const execucoes = await Promise.all(escolhidas.map((v) => rodar(v, raiz, saidas)))
  const todos = []
  const avisos = []
  for (let i = 0; i < escolhidas.length; i++) {
    const v = escolhidas[i]
    const registros = await coletarUma(v, raiz, execucoes[i], carregarColetor, PRAZO_COLETOR, avisos)
    todos.push(...registros)
    if (registros.length > 0) {
      const brutas = [`${relSaidas}/${v.nome}.log`]
      if (fs.existsSync(execucoes[i].json)) brutas.push(`${v.nome}.json`)
      console.log(`\n--- ${v.nome} (${v.ids.join(', ')}): ${registros.length} ocorrência(s); saída bruta em ${brutas.join(' e ')}`)
      for (const r of registros) console.log(`  ${r.id} ${r.arquivo}  ${r.detalhe}`)
    }
  }

  const linhas = consolidar(todos)
  fs.writeFileSync(path.join(saidas, 'violacoes.txt'), linhas.map((l) => `${l}\n`).join(''))
  fs.writeFileSync(path.join(saidas, 'avisos.txt'), avisos.map((a) => `aviso: ${a}\n`).join(''))
  apontarUltima(saidas)
  limparAntigas(saidas)

  if (avisos.length > 0) {
    console.log('')
    console.log('==> avisos (não reprovam)')
    for (const a of avisos) console.log(`aviso: ${a}`)
  }

  console.log('')
  if (linhas.length === 0) {
    console.log('==> resultado')
    console.log(`gates ok (${escolhidas.length} verificações, nenhuma violação${avisos.length > 0 ? `; ${avisos.length} aviso(s) acima` : ''})`)
  } else {
    console.log('==> violações (ID arquivo)')
    for (const l of linhas) console.log(l)
    console.log('')
    console.log(`${linhas.length} violação(ões): ${resumo(linhas)}`)
  }
  console.log(`Saída bruta das ferramentas: ${relSaidas}/ (a última execução também em .balcao/gates/ultima) · regras e como corrigir: docs/gates.md`)
  return linhas.length === 0 ? 0 : 1
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { values: a } = parseArgs({
    options: { raiz: { type: 'string' }, saidas: { type: 'string' }, rapido: { type: 'boolean', default: false } },
  })
  if (!a.raiz || !a.saidas) {
    aviso('uso: node scripts/gates/executar.mjs --raiz <raiz> --saidas <pasta> [--rapido]')
    process.exit(2)
  }
  const interromper = (codigo) => () => {
    matarTodos()
    aviso('\ngates interrompidos: nenhuma lista de violações foi produzida.')
    process.exit(codigo)
  }
  process.on('SIGINT', interromper(130))
  process.on('SIGTERM', interromper(143))
  process.on('SIGHUP', interromper(129))
  try {
    process.exitCode = await principal(a)
  } catch (e) {
    matarTodos()
    aviso(`\nerro interno do executor: ${e?.stack ?? e}`)
    aviso('o resultado dos gates não vale; nenhuma lista de violações foi produzida.')
    process.exitCode = ERRO_INTERNO
  }
}
