// R4 (spec 09, requisito 4): todo AGENTS.md do repositório tem no máximo 60 linhas e só cita caminho
// (e script npm) que existe; o da raiz é obrigatório. Verificador e coletor no mesmo módulo.
//
// Determinístico: o mesmo commit dá o mesmo resultado com ou sem ambiente no ar e com ou sem
// node_modules. Por isso tudo sai de `git ls-files --cached --others --exclude-standard` (rastreados e
// novos ainda não adicionados, respeitando o .gitignore, que cobre node_modules/, .balcao/ e .env):
//   - quais arquivos: os de nome exato `AGENTS.md` dessa lista, fora de kit-gates/ e blackbox/;
//   - "o caminho existe": é um arquivo dessa lista (e está no disco) ou uma pasta que contém um. Um
//     arquivo ignorado (api/.env, dist/, node_modules/) não conta como existente, esteja ou não no disco.
//
// O que é conferido em cada trecho entre crases e em cada linha de bloco de código cercado (``` ou ~~~):
//   - o caminho do comando: o trecho sem o `./` inicial, sem `#âncora` e sem os argumentos
//     (`./scripts/violacao.sh R1 aplicar` -> scripts/violacao.sh); com interpretador (`bash x.sh`,
//     `node x.mjs`), o primeiro argumento que não é opção. Só conta se tiver `/` ou terminar numa
//     extensão de EXTENSOES;
//   - em cada comando do trecho (separados por `&&`, `||`, `;`, `|`): a pasta de `cd <pasta>`, e o
//     script de `npm run <nome>` (e `npm test`), procurado nos `scripts` do package.json da pasta do
//     `cd` anterior no mesmo trecho; sem `cd`, basta existir em algum package.json listado (api/,
//     web/, blackbox/). É a mentira que motivou a regra: o CLAUDE.md legado mandava `npm run migrate`.
//   Num AGENTS.md de subpasta, caminho e pasta valem se existirem a partir da raiz OU da pasta dele.
// Também o alvo de link Markdown relativo (`[texto](docs/gates.md)`), sem `#âncora`, resolvido só a
// partir da pasta do AGENTS.md, como o Markdown faz.
// Fica fora (além da lista FORA, com o motivo de cada item): os outros argumentos de um comando além
// do primeiro caminho, outros comandos (`npx`, `git`, `docker`, `npm` sem `run`/`test`) e se o comando
// funciona de verdade. Identificador de código como `process.env` ou `import.meta.env` já fica fora
// porque `.env` não é extensão da lista e não há `/`.
//
// CLI (chamada por verificacoes.mjs): node scripts/gates/agents-md.mjs --raiz <raiz> --saida <json>
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { lerJson, limpar, listarFontes, naoExecutou } from './comum.mjs'

export const MAX_LINHAS = 60
const NOME = 'AGENTS.md'
const PASTAS_FORA = ['kit-gates/', 'blackbox/'] // material do avaliador, não documentação do projeto
const EXTENSOES = /\.(md|sh|ts|tsx|mjs|js|json|yml|prisma|css|html)$/
const INTERPRETADORES = new Set(['bash', 'sh', 'zsh', 'node', 'source', '.', 'cat', 'less', 'head', 'tail'])

const FORA = [
  [/[<>]/, 'placeholder (`<arquivo>`): não é um caminho, é um lugar a preencher'],
  [/^[\w.-]+@[\w.-]+:/, 'endereço Git (`git@github.com:org/repo.git`)'],
  [/^[a-z][a-z0-9+.-]*:/i, 'URL ou esquema (`http://...`, `mailto:`)'],
  [/[*{}]/, 'glob (`api/src/**/*.test.ts`, `{a,b}`): descreve um conjunto, não um arquivo'],
  [/^@/, 'pacote com escopo (`@prisma/client`) ou citação (`@AGENTS.md`)'],
  [/^[/~]/, 'caminho absoluto ou da home (`/api/health` é rota HTTP; `/tmp` é do sistema): não é do repositório'],
  [/\$/, 'variável de shell (`$HOME/x`): o valor só existe em tempo de execução'],
  [/(^|\/)(\.balcao|node_modules)(\/|$)/, 'estado gerado em tempo de execução (`.balcao/`, `node_modules/`), ignorado pelo Git'],
]

// Motivo para o trecho ficar fora, ou null.
export function motivoFora(t) {
  for (const [padrao, motivo] of FORA) if (padrao.test(t)) return motivo
  return null
}

const semAspas = (t) => t.replace(/^["']+|["',;:]+$/g, '')

// Caminho que um trecho entre crases (ou linha de bloco de código) cita, ou null.
export function caminhoDoTrecho(trecho) {
  const palavras = trecho.trim().split(/\s+/).filter(Boolean)
  let alvo = palavras[0] ?? ''
  if (INTERPRETADORES.has(alvo)) alvo = palavras.slice(1).find((p) => !p.startsWith('-')) ?? ''
  return normalizar(semAspas(alvo))
}

function limparCaminho(bruto) {
  let t = bruto.replace(/#.*$/, '').replace(/:\d+(:\d+)?$/, '') // docs/gates.md#r1, api/src/main.ts:12
  while (t.startsWith('./')) t = t.slice(2)
  return t
}

function normalizar(bruto) {
  if (!bruto || motivoFora(bruto)) return null
  let t = limparCaminho(bruto)
  if (!t.includes('/') && !EXTENSOES.test(t)) return null
  t = t.replace(/\/+$/, '') // `docs/` é a pasta docs
  return t || null
}

// Pasta de `cd <pasta>` (qualquer nome conta, com ou sem `/`), ou null se fica fora.
function pastaDoCd(bruto) {
  const t = semAspas(bruto ?? '')
  if (!t || t === '-' || t.startsWith('-') || motivoFora(t)) return null
  return limparCaminho(t).replace(/\/+$/, '') || '.'
}

// `cd` e `npm run` de um trecho: [{ tipo: 'pasta', caminho }, { tipo: 'script', nome, pasta }].
export function comandosDoTrecho(trecho) {
  const itens = []
  let pasta = null // pasta do último `cd` válido no trecho; undefined = `cd` para lugar desconhecido
  for (const comando of trecho.split(/&&|\|\||;|\|/)) {
    const p = comando.trim().split(/\s+/).filter(Boolean)
    if (p[0] === 'cd') {
      const alvo = pastaDoCd(p[1])
      if (alvo !== null) itens.push({ tipo: 'pasta', caminho: alvo })
      pasta = alvo === null ? undefined : alvo
    } else if (p[0] === 'npm') {
      const nome = p[1] === 'run' || p[1] === 'run-script' ? p[2] : p[1] === 'test' ? 'test' : null
      if (nome && !nome.startsWith('-') && !motivoFora(nome) && pasta !== undefined) itens.push({ tipo: 'script', nome: semAspas(nome), pasta })
    }
  }
  return itens
}

const resolver = (pastaDoArquivo, caminho) => path.posix.normalize(path.posix.join(pastaDoArquivo, caminho))

// Candidatos a partir da raiz e, em subpasta, também a partir da pasta do AGENTS.md.
const candidatos = (pastaDoArquivo, caminho) => [...new Set([path.posix.normalize(caminho), resolver(pastaDoArquivo, caminho)])]

// O que um AGENTS.md cita: { linha, caminho, candidatos } (basta um existir) e
// { linha, script, pastas } (pastas candidatas do `cd`, ou null = qualquer package.json).
export function citacoes(texto, pastaDoArquivo = '.') {
  const achadas = []
  let cerca = null
  const trecho = (t, linha) => {
    const caminho = caminhoDoTrecho(t)
    if (caminho !== null) achadas.push({ linha, caminho, candidatos: candidatos(pastaDoArquivo, caminho) })
    for (const c of comandosDoTrecho(t)) {
      if (c.tipo === 'pasta') achadas.push({ linha, caminho: c.caminho, candidatos: candidatos(pastaDoArquivo, c.caminho) })
      else achadas.push({ linha, script: c.nome, pastas: c.pasta === null ? null : candidatos(pastaDoArquivo, c.pasta) })
    }
  }
  texto.split('\n').forEach((bruta, i) => {
    const linha = bruta.replace(/\r$/, '')
    const abre = /^\s*(```+|~~~+)/.exec(linha)
    if (abre) {
      if (!cerca) cerca = abre[1][0]
      else if (abre[1][0] === cerca) cerca = null
      return
    }
    if (cerca) {
      if (!/^\s*#/.test(linha)) trecho(linha.replace(/^\s*\$\s+/, ''), i + 1)
      return
    }
    for (const m of linha.matchAll(/`([^`]+)`/g)) trecho(m[1], i + 1)
    for (const m of linha.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      const caminho = normalizar(m[1].replace(/#.*$/, ''))
      if (caminho !== null) {
        const alvo = resolver(pastaDoArquivo, caminho)
        achadas.push({ linha: i + 1, caminho: alvo, candidatos: [alvo] })
      }
    }
  })
  return achadas
}

const contarLinhas = (texto) => (texto === '' ? 0 : texto.replace(/\n$/, '').split('\n').length)

export function verificar(raiz) {
  const { fontes } = listarFontes(raiz, ['.'], ['*'])
  if (fontes === null) throw new Error('git ls-files falhou')
  const existentes = new Set(['.'])
  for (const f of fontes) {
    existentes.add(f)
    for (let d = path.posix.dirname(f); d !== '.'; d = path.posix.dirname(d)) existentes.add(d)
  }
  const existe = (c) => existentes.has(c)
  // scripts de cada package.json listado; lidos sob demanda (ilegível vira achado de quem cita)
  const cacheScripts = new Map()
  const scriptsDe = (pkg) => {
    if (!cacheScripts.has(pkg)) {
      try {
        cacheScripts.set(pkg, { scripts: JSON.parse(fs.readFileSync(path.join(raiz, pkg), 'utf8')).scripts ?? {} })
      } catch (e) {
        cacheScripts.set(pkg, { erro: `${pkg} ilegível: ${e.message}` })
      }
    }
    return cacheScripts.get(pkg)
  }
  const todosPkgs = fontes.filter((f) => path.posix.basename(f) === 'package.json')

  const agentes = fontes.filter((f) => path.posix.basename(f) === NOME && !PASTAS_FORA.some((p) => f.startsWith(p)))
  const achados = []
  if (!agentes.includes(NOME)) achados.push({ arquivo: NOME, motivo: 'AGENTS.md da raiz ausente (é obrigatório)' })
  for (const arquivo of agentes) {
    let texto
    try {
      texto = fs.readFileSync(path.join(raiz, arquivo), 'utf8')
    } catch (e) {
      achados.push({ arquivo, motivo: `ilegível: ${e.message}` })
      continue
    }
    const n = contarLinhas(texto)
    if (n > MAX_LINHAS) achados.push({ arquivo, motivo: `${n} linhas (máximo ${MAX_LINHAS})` })
    for (const c of citacoes(texto, path.posix.dirname(arquivo))) {
      if (c.script === undefined) {
        if (!c.candidatos.some(existe)) achados.push({ arquivo, motivo: `linha ${c.linha}: cita \`${c.caminho}\`, que não existe no repositório` })
        continue
      }
      // Pasta do `cd` inexistente já é achado próprio; aqui só se confere o script.
      const pastas = c.pastas === null ? null : c.pastas.filter(existe)
      if (pastas !== null && pastas.length === 0) continue
      const pkgs = pastas === null ? todosPkgs : pastas.map((p) => (p === '.' ? 'package.json' : `${p}/package.json`)).filter(existe)
      const onde = pastas === null ? 'em nenhum package.json do repositório' : `em ${pastas.map((p) => (p === '.' ? 'package.json' : `${p}/package.json`)).join(' nem ')}`
      if (pkgs.length === 0) {
        achados.push({ arquivo, motivo: `linha ${c.linha}: \`npm run ${c.script}\`, mas não há package.json ${pastas === null ? 'no repositório' : `em ${pastas.join(' nem ')}`}` })
        continue
      }
      const lidos = pkgs.map(scriptsDe)
      if (lidos.some((l) => l.scripts && Object.hasOwn(l.scripts, c.script))) continue
      for (const l of lidos) if (l.erro) achados.push({ arquivo, motivo: `linha ${c.linha}: ${l.erro}` })
      achados.push({ arquivo, motivo: `linha ${c.linha}: \`npm run ${c.script}\`, script que não existe ${onde}` })
    }
  }
  return { arquivos: agentes, achados }
}

export function coletar(entrada) {
  const json = lerJson(entrada.saida)
  if (entrada.codigo !== 0 || json.erro || !Array.isArray(json.valor?.achados)) {
    return naoExecutou(entrada, `verificador de AGENTS.md não executou${json.erro ? `: ${json.erro}` : ''}`)
  }
  const [id] = entrada.ids
  return json.valor.achados.map((a) => ({ id, arquivo: a.arquivo, detalhe: limpar(a.motivo) }))
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { values: a } = parseArgs({ options: { raiz: { type: 'string', default: '.' }, saida: { type: 'string' } } })
  try {
    const r = verificar(path.resolve(a.raiz))
    const texto = JSON.stringify(r, null, 1)
    if (!a.saida) console.log(texto)
    else {
      fs.writeFileSync(a.saida, texto)
      console.log(`AGENTS.md: ${r.arquivos.length} arquivo(s) (${r.arquivos.join(', ') || 'nenhum'}), ${r.achados.length} problema(s)`)
    }
  } catch (e) {
    console.error(`AGENTS.md: ${e.message}`)
    process.exitCode = 1
  }
}
