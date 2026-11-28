// Identidade da cópia (clone ou worktree): derivada do caminho absoluto real da raiz.
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ehPrincipal, lerOpcoes, rodarCli, ErroDeUso } from './cli.mjs'

const TAMANHO_HASH = 10
const TAMANHO_MAXIMO_NOME = 40
// Dentro de um hook do Git (ou de um `git --git-dir/--work-tree`) estas variáveis vêm herdadas e
// fariam o git responder pelo repositório, pela árvore ou pelo índice de quem as exportou, não pela
// pasta pedida em `-C`. Toda chamada ao git dos scripts usa este ambiente (spec 11).
const VARIAVEIS_DO_GIT = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_COMMON_DIR']

export function ambienteSemGit(base = process.env) {
  const env = { ...base }
  for (const nome of VARIAVEIS_DO_GIT) delete env[nome]
  return env
}

export function resolverRaiz(dir = process.cwd()) {
  const env = ambienteSemGit()
  let saida
  try {
    saida = execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch {
    throw new Error(`"${dir}" não está dentro de uma cópia Git do Balcão (git rev-parse --show-toplevel falhou)`)
  }
  // Só a quebra de linha final: um nome de pasta pode terminar em espaço.
  // realpath porque no macOS /tmp e /var são links e o git pode devolver qualquer uma das formas.
  return fs.realpathSync(saida.replace(/\r?\n$/, ''))
}

export function normalizarNome(nome) {
  return nome
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, TAMANHO_MAXIMO_NOME)
    .replace(/-+$/, '')
}

export function hashCurto(raiz) {
  return crypto.createHash('sha256').update(raiz).digest('hex').slice(0, TAMANHO_HASH)
}

export function identidadeDe(raiz) {
  const nome = normalizarNome(path.basename(raiz))
  const hash = hashCurto(raiz)
  return nome ? `balcao-${nome}-${hash}` : `balcao-${hash}`
}

export function descreverCopia(dir = process.cwd()) {
  const raiz = resolverRaiz(dir)
  return { raiz, identidade: identidadeDe(raiz), estado: path.join(raiz, '.balcao') }
}

const USO = `uso: node scripts/lib/identidade.mjs [id|raiz] [--dir <pasta>]
  id    imprime a identidade (nome do projeto do Docker Compose); é o padrão
  raiz  imprime o caminho absoluto real da raiz da cópia
A cópia é a que contém o diretório atual, ou --dir.
Saída: 0 ok; 2 erro (fora de uma cópia Git, uso inválido).`

function principal(args) {
  const { values, positionals } = lerOpcoes(args, { dir: { type: 'string' } })
  const sub = positionals[0] ?? 'id'
  if (sub !== 'id' && sub !== 'raiz') throw new ErroDeUso(`subcomando desconhecido: ${sub}`)
  const copia = descreverCopia(values.dir ?? process.cwd())
  console.log(sub === 'id' ? copia.identidade : copia.raiz)
  return 0
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
