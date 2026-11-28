// R7 (spec 19): o registro de incidentes (docs/incidentes.md) é conferido contra o histórico do Git.
// Verificador e coletor no mesmo módulo, no molde do da R4 (agents-md.mjs).
//
// Formato (vale sempre, inclusive em clone raso):
//   - toda entrada `### I-NN` tem uma, e só uma, linha `- **Commit:** `<hash>` · `<arquivo-chave>``;
//   - toda entrada tem linha na tabela-resumo (a tabela com as colunas ID, Commit e Arquivo-chave) com
//     o mesmo hash e o mesmo arquivo, e toda linha da tabela tem entrada; ID repetido é achado;
//   - o hash tem de 7 a 40 caracteres hexadecimais.
// Blocos de código cercado (``` ou ~~~) não são lidos: é onde fica o modelo de entrada do documento.
// Cerca aberta até o fim do arquivo é achado (esconderia o resto). Uma entrada vai até o próximo título
// de nível 1 a 3 (`#`, `##`, `###`); subtítulo `####` dentro dela não a encerra.
//
// Histórico (só com histórico completo), com `git -C <raiz>` e sem as variáveis GIT_* herdadas:
//   - o hash resolve para um único commit (`git rev-parse --verify --quiet <hash>^{commit}`; prefixo
//     ambíguo não resolve e é achado);
//   - o commit é ancestral de HEAD (`git merge-base --is-ancestor`);
//   - o commit altera o arquivo-chave pelo nome citado (`git diff-tree --no-renames -r -m --root`).
// Em clone raso (`git rev-parse --is-shallow-repository` = true) o histórico não está todo na cópia:
// a parte do histórico é pulada e sai um aviso (AVISO_RASO), que não reprova.
//
// Fica de fora: se a mudança feita pelo commit é a que a entrada descreve (a regra confere que o commit
// toca o arquivo, não o conteúdo da mudança) e o texto das outras linhas da entrada.
//
// CLI (chamada por verificacoes.mjs): node scripts/gates/incidentes.mjs --raiz <raiz> --saida <json>
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { ambienteSemGit } from '../lib/identidade.mjs'
import { lerJson, limpar, naoExecutou } from './comum.mjs'

export const ARQUIVO = 'docs/incidentes.md'
export const AVISO_RASO = 'clone raso: registro de incidentes não conferido; `git fetch --unshallow` para conferir'

const ENTRADA = /^###\s+(I-\d+)(?=\s|$)/
const LINHA_COMMIT = /^\s*[-*]\s+\*\*Commit:\*\*/
const COMMIT = /^\s*[-*]\s+\*\*Commit:\*\*\s+`([^`]+)`\s+·\s+`([^`]+)`\s*$/
const HASH = /^[0-9a-f]{7,40}$/i
const TITULO = /^(#{1,6})\s/

const celulas = (linha) =>
  linha
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim())
const semCrase = (c) => c.replace(/^`+|`+$/g, '').trim()

// Lê o texto do registro: entradas (com a linha de commit, se houver), linhas da tabela e achados de
// formato que não dependem do cruzamento.
export function analisar(texto) {
  const linhas = texto.split('\n').map((l) => l.replace(/\r$/, ''))
  const entradas = []
  const tabela = []
  const achados = []
  let temTabela = false
  let cerca = null
  let linhaDaCerca = 0
  let atual = null
  let colunas = null // índices de ID, Commit e Arquivo-chave na tabela em leitura
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i]
    const abre = /^\s*(```+|~~~+)/.exec(linha)
    if (abre) {
      if (!cerca) {
        cerca = abre[1][0]
        linhaDaCerca = i + 1
      } else if (abre[1][0] === cerca) cerca = null
      colunas = null
      continue
    }
    if (cerca) continue

    if (colunas) {
      if (/^\s*\|/.test(linha)) {
        const c = celulas(linha)
        if (c.every((x) => /^:?-+:?$/.test(x))) continue
        tabela.push({ linha: i + 1, id: semCrase(c[colunas.id] ?? ''), hash: semCrase(c[colunas.commit] ?? ''), arquivo: semCrase(c[colunas.arquivo] ?? '') })
        continue
      }
      colunas = null
    } else if (/^\s*\|/.test(linha)) {
      const c = celulas(linha)
      const id = c.indexOf('ID')
      const commit = c.indexOf('Commit')
      const arquivo = c.indexOf('Arquivo-chave')
      if (id >= 0 && commit >= 0 && arquivo >= 0) {
        if (temTabela) achados.push({ entrada: 'tabela', motivo: `linha ${i + 1}: segunda tabela-resumo (deve haver uma só)` })
        temTabela = true
        colunas = { id, commit, arquivo }
        continue
      }
    }

    const titulo = TITULO.exec(linha)
    if (titulo && titulo[1].length <= 3) {
      atual = null
      const m = ENTRADA.exec(linha)
      if (m) {
        atual = { id: m[1], linha: i + 1, commits: [], malformadas: [] }
        entradas.push(atual)
      }
      continue
    }
    if (atual && LINHA_COMMIT.test(linha)) {
      const m = COMMIT.exec(linha)
      if (m) atual.commits.push({ hash: m[1].trim(), arquivo: m[2].trim() })
      else atual.malformadas.push(i + 1)
    }
  }
  if (cerca) achados.push({ entrada: null, motivo: `linha ${linhaDaCerca}: cerca de código sem fechar (o resto do arquivo não foi lido)` })
  if (!temTabela) achados.push({ entrada: 'tabela', motivo: 'tabela-resumo (colunas ID, Commit e Arquivo-chave) não encontrada' })
  return { entradas, tabela, achados }
}

// Achados de formato: linha de commit, tabela e o formato do hash.
export function conferirFormato({ entradas, tabela, achados: iniciais }) {
  const achados = [...iniciais]
  const porId = new Map()
  for (const e of entradas) {
    if (porId.has(e.id)) {
      achados.push({ entrada: e.id, motivo: `linha ${e.linha}: entrada repetida (a primeira está na linha ${porId.get(e.id).linha})` })
      continue
    }
    porId.set(e.id, e)
    for (const n of e.malformadas) achados.push({ entrada: e.id, motivo: `linha ${n}: linha **Commit:** fora do formato \`<hash>\` · \`<arquivo-chave>\`` })
    if (e.commits.length === 0 && e.malformadas.length === 0) {
      achados.push({ entrada: e.id, motivo: 'sem a linha **Commit:** `<hash>` · `<arquivo-chave>`' })
    }
    if (e.commits.length > 1) achados.push({ entrada: e.id, motivo: `${e.commits.length} linhas **Commit:** (deve haver uma só)` })
    e.commit = e.commits.length === 1 && e.malformadas.length === 0 ? e.commits[0] : null
    if (e.commit && !HASH.test(e.commit.hash)) {
      achados.push({ entrada: e.id, motivo: `hash \`${e.commit.hash}\` não tem de 7 a 40 caracteres hexadecimais` })
    }
  }
  const linhasPorId = new Map()
  for (const l of tabela) {
    if (!/^I-\d+$/.test(l.id)) {
      achados.push({ entrada: 'tabela', motivo: `linha ${l.linha}: ID \`${l.id}\` fora do formato I-NN` })
      continue
    }
    if (linhasPorId.has(l.id)) {
      achados.push({ entrada: l.id, motivo: `linha ${l.linha}: segunda linha na tabela (a primeira está na linha ${linhasPorId.get(l.id).linha})` })
      continue
    }
    linhasPorId.set(l.id, l)
    if (!porId.has(l.id)) achados.push({ entrada: l.id, motivo: `linha ${l.linha}: linha da tabela sem entrada \`### ${l.id}\`` })
  }
  for (const e of porId.values()) {
    const l = linhasPorId.get(e.id)
    if (!l) {
      achados.push({ entrada: e.id, motivo: 'entrada sem linha na tabela-resumo' })
      continue
    }
    if (e.commit && (l.hash !== e.commit.hash || l.arquivo !== e.commit.arquivo)) {
      achados.push({
        entrada: e.id,
        motivo: `a tabela (linha ${l.linha}) diz \`${l.hash}\` · \`${l.arquivo}\`, e a entrada, \`${e.commit.hash}\` · \`${e.commit.arquivo}\``,
      })
    }
  }
  return { achados, conferiveis: [...porId.values()].filter((e) => e.commit && HASH.test(e.commit.hash)) }
}

function git(raiz, args) {
  const r = spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8', env: ambienteSemGit(), maxBuffer: 64 * 1024 * 1024, timeout: 60_000 })
  if (r.error) throw new Error(`git ${args[0]} não executou: ${r.error.message}`)
  return { codigo: r.status, saida: r.stdout, erro: r.stderr.trim() }
}

export function raso(raiz) {
  const r = git(raiz, ['rev-parse', '--is-shallow-repository'])
  if (r.codigo !== 0) throw new Error(`git rev-parse --is-shallow-repository falhou em ${raiz}: ${r.erro || `código ${r.codigo}`}`)
  return r.saida.trim() === 'true'
}

// Achados de histórico de cada entrada conferível: o hash resolve, é ancestral de HEAD e altera o arquivo.
export function conferirHistorico(raiz, entradas) {
  const achados = []
  const cache = new Map() // hash -> { erro } | { arquivos: Set }
  const resolver = (hash) => {
    if (cache.has(hash)) return cache.get(hash)
    let r = git(raiz, ['rev-parse', '--verify', '--quiet', `${hash}^{commit}`])
    let resultado
    if (r.codigo !== 0) {
      resultado = { erro: `hash \`${hash}\` não resolve para um único commit (inexistente ou prefixo ambíguo)` }
    } else {
      const completo = r.saida.trim()
      r = git(raiz, ['merge-base', '--is-ancestor', completo, 'HEAD'])
      if (r.codigo === 1) resultado = { erro: `commit \`${hash}\` não é ancestral de HEAD` }
      else if (r.codigo !== 0) resultado = { erro: `não foi possível conferir se \`${hash}\` é ancestral de HEAD: ${r.erro || `código ${r.codigo}`}` }
      else {
        r = git(raiz, ['diff-tree', '--no-renames', '-r', '-m', '--root', '--no-commit-id', '--name-only', '-z', completo])
        if (r.codigo !== 0) resultado = { erro: `git diff-tree falhou para \`${hash}\`: ${r.erro || `código ${r.codigo}`}` }
        else resultado = { arquivos: new Set(r.saida.split('\0').filter(Boolean)) }
      }
    }
    cache.set(hash, resultado)
    return resultado
  }
  for (const e of entradas) {
    const r = resolver(e.commit.hash)
    if (r.erro) achados.push({ entrada: e.id, motivo: r.erro })
    else if (!r.arquivos.has(e.commit.arquivo)) achados.push({ entrada: e.id, motivo: `commit \`${e.commit.hash}\` não altera \`${e.commit.arquivo}\`` })
  }
  return achados
}

export function verificar(raiz) {
  let texto
  try {
    texto = fs.readFileSync(path.join(raiz, ARQUIVO), 'utf8')
  } catch (e) {
    return { arquivo: ARQUIVO, entradas: 0, raso: false, aviso: null, achados: [{ entrada: null, motivo: `${ARQUIVO} ilegível ou ausente: ${e.message}` }] }
  }
  const lido = analisar(texto)
  const { achados, conferiveis } = conferirFormato(lido)
  const ehRaso = raso(raiz)
  if (!ehRaso) achados.push(...conferirHistorico(raiz, conferiveis))
  return { arquivo: ARQUIVO, entradas: lido.entradas.length, raso: ehRaso, aviso: ehRaso ? AVISO_RASO : null, achados }
}

export function coletar(entrada) {
  const json = lerJson(entrada.saida)
  if (entrada.codigo !== 0 || json.erro || !Array.isArray(json.valor?.achados)) {
    return naoExecutou(entrada, `verificador do registro de incidentes não executou${json.erro ? `: ${json.erro}` : ''}`)
  }
  const [id] = entrada.ids
  if (json.valor.aviso && typeof entrada.avisar === 'function') entrada.avisar(`${id} ${ARQUIVO}  ${json.valor.aviso}`)
  return json.valor.achados.map((a) => ({ id, arquivo: ARQUIVO, detalhe: limpar(a.entrada ? `${a.entrada}: ${a.motivo}` : a.motivo) }))
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { values: a } = parseArgs({ options: { raiz: { type: 'string', default: '.' }, saida: { type: 'string' } } })
  try {
    const r = verificar(path.resolve(a.raiz))
    const texto = JSON.stringify(r, null, 1)
    if (!a.saida) console.log(texto)
    else {
      fs.writeFileSync(a.saida, texto)
      console.log(`registro de incidentes: ${r.entradas} entrada(s), ${r.achados.length} problema(s)${r.aviso ? `; aviso: ${r.aviso}` : ''}`)
    }
  } catch (e) {
    console.error(`registro de incidentes: ${e.message}`)
    process.exitCode = 1
  }
}
