// Testes das regras próprias que não são de lint: os verificadores R3 (supressao.mjs), R4
// (agents-md.mjs) e R7 (incidentes.mjs) em repositórios Git temporários, os padrões da R5 no
// dependency-cruiser, os exemplos de gates/violacoes/ e o scripts/violacao.sh. As regras R1, R2, R6 e R8
// (lint) estão em plugin-eslint.test.mjs. Todo Git daqui roda sem as variáveis GIT_* herdadas
// (ambienteSemGit): dentro de um hook, GIT_DIR/GIT_INDEX_FILE apontariam para o repositório de fora.
// Rodar: node --test scripts/gates/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as supressao from './supressao.mjs'
import * as agentes from './agents-md.mjs'
import * as incidentes from './incidentes.mjs'
import { ambienteSemGit } from '../lib/identidade.mjs'
import { REGRAS as REGRAS_DC } from './regras-depcruise.mjs'
import { VERIFICACOES } from './verificacoes.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const RAIZ = path.resolve(AQUI, '../..')

function repoTemporario(t, arquivos = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'regras-proprias-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  execFileSync('git', ['init', '-q', dir], { env: ambienteSemGit() })
  escrever(dir, arquivos)
  return dir
}

function escrever(dir, arquivos) {
  for (const [rel, conteudo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), conteudo)
  }
}

const adicionar = (dir, ...rels) => execFileSync('git', ['-C', dir, 'add', '--', ...rels], { env: ambienteSemGit() })

// --- R3: supressão

// As diretivas são montadas aqui para este arquivo de teste não conter o texto literal de nenhuma.
const D = { disable: 'eslint-' + 'disable', ignore: '@ts-' + 'ignore', expect: '@ts-' + 'expect-error', nocheck: '@ts-' + 'nocheck' }

test('R3: as quatro diretivas, em comentário de linha e de bloco, em .ts e .tsx, rastreado ou novo, em api/src e web/src', (t) => {
  const dir = repoTemporario(t, {
    'api/src/a.ts': `export const a = 1\n// ${D.ignore}\nexport const b: number = 'x'\n`,
    'api/src/b.ts': `/* ${D.disable} */\nexport const b = 1\n`,
    'api/src/c.ts': `export const c = 1 // ${D.disable}-line\n`,
    'web/src/D.tsx': `export const D = () => (\n  // ${D.expect}\n  <p />\n)\n`,
    'web/src/e.ts': `/** ${D.nocheck.toUpperCase()} */\nexport const e = 1\n`,
    'web/src/estilo.css': `/* ${D.disable} */\n`,
    'web/src/limpo.ts': 'export const limpo = 1\n',
  })
  adicionar(dir, 'api/src/a.ts', 'api/src/b.ts')
  const r = supressao.verificar(dir)
  assert.equal(r.arquivos, 7)
  assert.deepEqual(
    r.achados.map((a) => `${a.arquivo}:${a.linha}:${a.coluna} ${a.diretiva.toLowerCase()}`),
    [
      `api/src/a.ts:2:4 ${D.ignore}`,
      `api/src/b.ts:1:4 ${D.disable}`,
      `api/src/c.ts:1:23 ${D.disable}`,
      `web/src/D.tsx:2:6 ${D.expect}`,
      `web/src/e.ts:1:5 ${D.nocheck}`,
      `web/src/estilo.css:1:4 ${D.disable}`,
    ],
  )
})

test('R3: fora de api/src e web/src, arquivo ignorado pelo Git e arquivo apagado não são lidos', (t) => {
  const dir = repoTemporario(t, {
    '.gitignore': 'api/src/gerado/\n',
    'api/src/gerado/x.ts': `// ${D.ignore}\n`,
    'scripts/x.mjs': `// ${D.disable}\n`,
    'docs/x.md': `${D.nocheck}\n`,
    'api/test/x.ts': `// ${D.ignore}\n`,
    'web/vite.config.ts': `// ${D.ignore}\n`,
    'api/src/apagado.ts': `// ${D.ignore}\n`,
  })
  adicionar(dir, 'api/src/apagado.ts')
  fs.rmSync(path.join(dir, 'api/src/apagado.ts'))
  assert.deepEqual(supressao.verificar(dir).achados, [])
})

test('R3: arquivo ilegível (permissão ou link para ilegível) vira achado dele, e os outros são verificados', (t) => {
  const dir = repoTemporario(t, {
    'api/src/fechado.ts': 'export const a = 1\n',
    'api/src/fora/alvo.ts': 'export const b = 1\n',
    'web/src/x.ts': `// ${D.ignore}\n`,
  })
  fs.symlinkSync('fora/alvo.ts', path.join(dir, 'api/src/ligacao.ts'))
  fs.chmodSync(path.join(dir, 'api/src/fechado.ts'), 0o000)
  fs.chmodSync(path.join(dir, 'api/src/fora/alvo.ts'), 0o000)
  let r
  try {
    r = supressao.verificar(dir)
  } finally {
    fs.chmodSync(path.join(dir, 'api/src/fechado.ts'), 0o644)
    fs.chmodSync(path.join(dir, 'api/src/fora/alvo.ts'), 0o644)
  }
  assert.deepEqual(
    r.achados.map((a) => `${a.arquivo} ${a.erro ? `ilegível ${a.erro.split(':')[0]}` : a.diretiva}`),
    ['api/src/fechado.ts ilegível EACCES', 'api/src/fora/alvo.ts ilegível EACCES', 'api/src/ligacao.ts ilegível EACCES', `web/src/x.ts ${D.ignore}`],
  )
  const linhas = supressao.coletar({ raiz: dir, projeto: '.', ids: ['R3'], config: 'scripts/gates/supressao.mjs', codigo: 0, saida: JSON.stringify(r), log: '' })
  assert.match(linhas[0].detalhe, /^ilegível: EACCES/)
  assert.equal(linhas[0].id, 'R3')
})

test('R3: coletor vira R3 por achado e, se o verificador não executou, R3 no próprio verificador', () => {
  const v = VERIFICACOES.find((x) => x.nome === 'supressao')
  const base = { raiz: '/repo', projeto: '.', ids: v.ids, config: v.config, log: '', fontes: [], opcoes: {} }
  const saida = JSON.stringify({ arquivos: 2, achados: [{ arquivo: 'web/src/x.tsx', linha: 3, coluna: 5, diretiva: D.ignore }] })
  const r = supressao.coletar({ ...base, codigo: 0, saida })
  assert.deepEqual(r.map((x) => `${x.id} ${x.arquivo}`), ['R3 web/src/x.tsx'])
  assert.match(r[0].detalhe, /^3:5 diretiva de supressão/)
  for (const caso of [{ codigo: 1, saida: null, log: 'supressão: git ls-files falhou' }, { codigo: 0, saida: '{' }, { codigo: 0, saida: '{}' }]) {
    assert.deepEqual(supressao.coletar({ ...base, ...caso }).map((x) => `${x.id} ${x.arquivo}`), ['R3 scripts/gates/supressao.mjs'])
  }
})

// --- R4: AGENTS.md

const BASE_R4 = {
  'scripts/up.sh': '',
  'scripts/gates.sh': '',
  'docs/gates.md': '',
  'api/src/main.ts': '',
  'api/prisma/schema.prisma': '',
  'README.md': '',
  'api/package.json': JSON.stringify({ scripts: { test: 'vitest run', lint: 'eslint .' } }),
  'web/package.json': JSON.stringify({ scripts: { dev: 'vite' } }),
}

const linhas = (n) => Array.from({ length: n }, (_, i) => `linha ${i + 1}`).join('\n') + '\n'
const achadosR4 = (dir) => agentes.verificar(dir).achados.map((a) => `${a.arquivo} | ${a.motivo}`)

test('R4: o AGENTS.md da raiz pode citar identificador, glob, placeholder, URL, pacote e estado gerado', (t) => {
  const dir = repoTemporario(t, {
    ...BASE_R4,
    '.gitignore': 'node_modules\n.balcao\n',
    'AGENTS.md': [
      '# Agentes',
      'Suba com `./scripts/up.sh` e rode `./scripts/gates.sh --rapido`; regras em [gates](docs/gates.md#r1).',
      'Ambiente: `process.env`, `import.meta.env`, testes em `api/src/**/*.test.ts`, `{api,web}/src`.',
      'Linha final `<ID> <arquivo>`, endereço `<API>/api/health`, `http://localhost:4000`, [site](https://exemplo.com).',
      'Logs em `.balcao/logs`, binário em `api/node_modules/.bin/tsc`, pacote `@prisma/client`, rota `/api/health`.',
      'Pastas `api/` e `api/src/main.ts:3`, `README.md`, `bash scripts/gates.sh`, `cd api/src`, `npm test`.',
      '```bash',
      '# comentário em bloco: não é comando',
      '$ ./scripts/up.sh',
      'node --test scripts/lib/*.test.mjs',
      '```',
    ].join('\n'),
  })
  assert.deepEqual(achadosR4(dir), [])
})

test('R4: AGENTS.md da raiz com 61 linhas é acusado; com 60, não', (t) => {
  const dir = repoTemporario(t, { ...BASE_R4, 'AGENTS.md': linhas(60) })
  assert.deepEqual(achadosR4(dir), [])
  escrever(dir, { 'AGENTS.md': linhas(61) })
  assert.deepEqual(achadosR4(dir), ['AGENTS.md | 61 linhas (máximo 60)'])
  escrever(dir, { 'AGENTS.md': linhas(60).replace(/\n$/, '') })
  assert.deepEqual(achadosR4(dir), [], '60 linhas sem quebra final')
})

test('R4: caminho inexistente em crase, em bloco de código, em comando com interpretador e em link é acusado', (t) => {
  const dir = repoTemporario(t, {
    ...BASE_R4,
    'AGENTS.md': [
      'Rode `./scripts/nao-existe.sh --x`.',
      'Veja `docs/sumiu/` e `api/src/main.tsx`.',
      '```',
      'bash scripts/fantasma.sh',
      '```',
      'Link [x](docs/nada.md) e `../fora.md`.',
    ].join('\n'),
  })
  assert.deepEqual(achadosR4(dir), [
    'AGENTS.md | linha 1: cita `scripts/nao-existe.sh`, que não existe no repositório',
    'AGENTS.md | linha 2: cita `docs/sumiu`, que não existe no repositório',
    'AGENTS.md | linha 2: cita `api/src/main.tsx`, que não existe no repositório',
    'AGENTS.md | linha 4: cita `scripts/fantasma.sh`, que não existe no repositório',
    'AGENTS.md | linha 6: cita `../fora.md`, que não existe no repositório',
    'AGENTS.md | linha 6: cita `docs/nada.md`, que não existe no repositório',
  ])
})

test('R4: AGENTS.md novo em subpasta (não adicionado ao Git) é lido; crase a partir da raiz e link a partir da pasta', (t) => {
  const dir = repoTemporario(t, {
    ...BASE_R4,
    'AGENTS.md': 'Detalhe em `docs/gates.md`.\n',
    'web/AGENTS.md': 'Rode `scripts/nao-existe.sh`; esquema em `api/prisma/schema.prisma`; [leia](../README.md) e [isto](README.md).\n',
  })
  adicionar(dir, 'AGENTS.md')
  assert.deepEqual(agentes.verificar(dir).arquivos, ['AGENTS.md', 'web/AGENTS.md'])
  assert.deepEqual(achadosR4(dir), [
    'web/AGENTS.md | linha 1: cita `scripts/nao-existe.sh`, que não existe no repositório',
    'web/AGENTS.md | linha 1: cita `web/README.md`, que não existe no repositório',
  ])
})

test('R4: AGENTS.md da raiz ausente é acusado; os de node_modules, kit-gates e blackbox e outro nome não contam', (t) => {
  const grande = `${linhas(100)}\`scripts/nao-existe.sh\`\n`
  const dir = repoTemporario(t, {
    ...BASE_R4,
    '.gitignore': 'node_modules\n',
    'node_modules/pacote/AGENTS.md': grande,
    'api/node_modules/x/AGENTS.md': grande,
    'kit-gates/AGENTS.md': grande,
    'blackbox/AGENTS.md': grande,
    'docs/agents.md': grande,
    'docs/AGENTS.md.modelo': grande,
  })
  assert.deepEqual(achadosR4(dir), ['AGENTS.md | AGENTS.md da raiz ausente (é obrigatório)'])
  escrever(dir, { 'AGENTS.md': 'ok\n' })
  assert.deepEqual(achadosR4(dir), [])
})

test('R4: determinístico, só a listagem do Git conta (arquivo ignorado não existe, esteja ou não no disco)', (t) => {
  const dir = repoTemporario(t, { ...BASE_R4, '.gitignore': 'api/.env\ndist\n', 'AGENTS.md': 'Config em `api/.env` e build em `dist/index.js`.\n' })
  const sem = achadosR4(dir)
  escrever(dir, { 'api/.env': 'X=1\n', 'dist/index.js': '' })
  assert.deepEqual(achadosR4(dir), sem)
  assert.equal(sem.length, 2)
})

test('R4: âncora em crase e em bloco é retirada, e endereço Git não é caminho', (t) => {
  const dir = repoTemporario(t, {
    ...BASE_R4,
    'AGENTS.md': ['Regras em `docs/gates.md#r1` e `docs/gates.md#nao-importa`.', 'Remoto `git@github.com:org/repo.git`.', '```', 'cat docs/gates.md#g6', '```', 'Mas `docs/sumiu.md#r1` não existe.'].join('\n'),
  })
  assert.deepEqual(achadosR4(dir), ['AGENTS.md | linha 6: cita `docs/sumiu.md`, que não existe no repositório'])
})

test('R4: `npm run <nome>` é conferido nos scripts dos package.json; `cd <pasta>` confere a pasta', (t) => {
  const dir = repoTemporario(t, {
    ...BASE_R4,
    'AGENTS.md': [
      'Ok: `cd api && npm run test`, `npm run dev`, `npm run lint -- --fix`, `cd api && npm test`, `cd web`.', // 1
      'Mentira do legado: `npm run migrate`.', // 2
      'Script de outra pasta: `cd web && npm run lint`.', // 3
      'Pasta que não existe: `cd nao-existe && npm test`.', // 4
      'Pasta sem package.json: `cd docs && npm run test`.', // 5
      '```bash',
      'cd api',
      'npm run nao-existe', // 8: sem cd na mesma linha, vale qualquer package.json
      '```',
    ].join('\n'),
  })
  assert.deepEqual(achadosR4(dir), [
    'AGENTS.md | linha 2: `npm run migrate`, script que não existe em nenhum package.json do repositório',
    'AGENTS.md | linha 3: `npm run lint`, script que não existe em web/package.json',
    'AGENTS.md | linha 4: cita `nao-existe`, que não existe no repositório',
    'AGENTS.md | linha 5: `npm run test`, mas não há package.json em docs',
    'AGENTS.md | linha 8: `npm run nao-existe`, script que não existe em nenhum package.json do repositório',
  ])
})

test('R4: em AGENTS.md de subpasta, crase e `cd` valem pela raiz ou pela pasta dele; link, só pela pasta', (t) => {
  const dir = repoTemporario(t, {
    ...BASE_R4,
    'AGENTS.md': 'ok\n',
    'api/AGENTS.md': ['`src/main.ts` e `api/src/main.ts`, `cd src`, `prisma/schema.prisma`.', 'Link [ok](src/main.ts) e [errado](api/src/main.ts); `src/sumiu.ts`.'].join('\n'),
  })
  assert.deepEqual(achadosR4(dir), [
    'api/AGENTS.md | linha 2: cita `src/sumiu.ts`, que não existe no repositório',
    'api/AGENTS.md | linha 2: cita `api/api/src/main.ts`, que não existe no repositório',
  ])
})

test('R4: arquivo ilegível vira achado dele e os outros são verificados', (t) => {
  const dir = repoTemporario(t, { ...BASE_R4, 'AGENTS.md': 'Rode `npm run test`.\n', 'web/AGENTS.md': 'x\n', 'docs/AGENTS.md': '`scripts/sumiu.sh`\n' })
  fs.chmodSync(path.join(dir, 'web/AGENTS.md'), 0o000)
  fs.chmodSync(path.join(dir, 'api/package.json'), 0o000)
  let r
  try {
    r = achadosR4(dir)
  } finally {
    fs.chmodSync(path.join(dir, 'web/AGENTS.md'), 0o644)
    fs.chmodSync(path.join(dir, 'api/package.json'), 0o644)
  }
  assert.ok(r.some((a) => /^web\/AGENTS\.md \| ilegível: EACCES/.test(a)), r.join('\n'))
  assert.ok(r.includes('docs/AGENTS.md | linha 1: cita `scripts/sumiu.sh`, que não existe no repositório'))
  assert.ok(r.some((a) => /^AGENTS\.md \| linha 1: api\/package\.json ilegível: EACCES/.test(a)), r.join('\n'))
})

test('R4: recorte do caminho citado', () => {
  const casos = {
    './scripts/violacao.sh R1 aplicar': 'scripts/violacao.sh',
    'bash kit-gates/verificar.sh . "./scripts/gates.sh"': 'kit-gates/verificar.sh',
    'node --test scripts/lib/a.test.mjs': 'scripts/lib/a.test.mjs',
    'docs/': 'docs',
    'README.md': 'README.md',
    'api/src/main.ts:12': 'api/src/main.ts',
    'git grep -n x -- api/src': null,
    'npm test': null,
    'process.env': null,
    'import.meta.env': null,
    'api/src/**/*.test.ts': null,
    '<API>/x': null,
    'https://x.dev/a.md': null,
    '.balcao/logs': null,
    'node_modules/.bin/x': null,
    '@prisma/client': null,
    '/api/health': null,
    '$HOME/x.sh': null,
    'G4 api/src/http/routes/stats.ts': null,
  }
  for (const [trecho, esperado] of Object.entries(casos)) assert.equal(agentes.caminhoDoTrecho(trecho), esperado, trecho)
})

test('R4: coletor vira R4 no AGENTS.md e, se o verificador não executou, R4 no próprio verificador', () => {
  const v = VERIFICACOES.find((x) => x.nome === 'agents-md')
  const base = { raiz: '/repo', projeto: '.', ids: v.ids, config: v.config, log: '', fontes: [], opcoes: {} }
  const saida = JSON.stringify({ arquivos: ['AGENTS.md'], achados: [{ arquivo: 'web/AGENTS.md', motivo: 'linha 1: cita `x/y`' }] })
  assert.deepEqual(agentes.coletar({ ...base, codigo: 0, saida }).map((x) => `${x.id} ${x.arquivo}`), ['R4 web/AGENTS.md'])
  assert.deepEqual(agentes.coletar({ ...base, codigo: 1, saida: null }).map((x) => `${x.id} ${x.arquivo}`), ['R4 scripts/gates/agents-md.mjs'])
})

test('R4: o AGENTS.md deste repositório passa', () => {
  assert.deepEqual(agentes.verificar(RAIZ).achados, [])
})

// --- R7: registro de incidentes

const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: ambienteSemGit() }).trim()

// Repositório com identidade própria (não depende do ~/.gitconfig) e sem hooks.
function repoR7(t) {
  const dir = repoTemporario(t)
  git(dir, 'config', 'user.name', 'Teste')
  git(dir, 'config', 'user.email', 'teste@exemplo.invalid')
  git(dir, 'config', 'commit.gpgsign', 'false')
  git(dir, 'config', 'core.hooksPath', path.join(dir, '.git', 'sem-hooks'))
  return dir
}

function commitar(dir, arquivos, mensagem) {
  escrever(dir, arquivos)
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', mensagem)
  return git(dir, 'rev-parse', '--short=8', 'HEAD')
}

// Registro no formato de docs/incidentes.md. `entradas` e `tabela`: [id, hash, arquivo]; uma entrada
// com hash null sai sem a linha de commit. O modelo (em bloco cercado) não é entrada.
function registro(entradas, tabela = entradas) {
  const linhasTabela = tabela.map(([id, hash, arquivo]) => `| ${id} | título | categoria | \`${hash}\` | \`${arquivo}\` | barreira nova |`)
  const blocos = entradas.map(([id, hash, arquivo]) =>
    [`### ${id} · título`, '', '- **O que aconteceu:** algo.', ...(hash === null ? [] : [`- **Commit:** \`${hash}\` · \`${arquivo}\``]), ''].join('\n'),
  )
  return [
    '# Registro de incidentes',
    '',
    '| ID | Título | Categoria | Commit | Arquivo-chave | Tipo |',
    '|---|---|---|---|---|---|',
    ...linhasTabela,
    '',
    '## Modelo de entrada',
    '',
    '```markdown',
    '### I-NN · <título curto>',
    '',
    '- **Commit:** `<hash>` · `<arquivo-chave>`',
    '```',
    '',
    '## Ambiente',
    '',
    ...blocos,
  ].join('\n')
}

// Pasta temporária fora de qualquer repositório (clone e worktree não podem ficar dentro do original).
function pastaVazia(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'r7-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

const escreverRegistro = (dir, ...args) => escrever(dir, { 'docs/incidentes.md': registro(...args) })
const achadosR7 = (r) => r.achados.map((a) => `${a.entrada}: ${a.motivo}`)

// Dois commits: `a` altera scripts/a.sh; `b` altera scripts/b.sh.
function historico(t) {
  const dir = repoR7(t)
  const a = commitar(dir, { 'scripts/a.sh': 'a\n' }, 'a')
  const b = commitar(dir, { 'scripts/b.sh': 'b\n' }, 'b')
  return { dir, a, b }
}

test('R7: registro correto passa; o modelo de entrada em bloco cercado não conta como entrada', (t) => {
  const { dir, a, b } = historico(t)
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh']])
  const r = incidentes.verificar(dir)
  assert.equal(r.entradas, 2)
  assert.equal(r.raso, false)
  assert.equal(r.aviso, null)
  assert.deepEqual(r.achados, [])
})

test('R7: entrada sem linha de commit, ou com a linha fora do formato, é acusada', (t) => {
  const { dir, a, b } = historico(t)
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-02', null, 'scripts/b.sh']], [['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh']])
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), ['I-02: sem a linha **Commit:** `<hash>` · `<arquivo-chave>`'])
  const texto = fs.readFileSync(path.join(dir, 'docs/incidentes.md'), 'utf8').replace('### I-02 · título\n', `### I-02 · título\n- **Commit:** ${b} · scripts/b.sh\n`)
  fs.writeFileSync(path.join(dir, 'docs/incidentes.md'), texto)
  assert.match(achadosR7(incidentes.verificar(dir)).join('\n'), /^I-02: linha \d+: linha \*\*Commit:\*\* fora do formato/)
})

test('R7: subtítulo #### dentro da entrada não a encerra; título ## ou ### encerra', (t) => {
  const { dir, a, b } = historico(t)
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh']])
  const arquivo = path.join(dir, 'docs/incidentes.md')
  let texto = fs.readFileSync(arquivo, 'utf8').replace('### I-01 · título\n', '### I-01 · título\n\n#### Detalhe\n\nmais texto\n')
  fs.writeFileSync(arquivo, texto)
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), [])
  texto = texto.replace('### I-02 · título\n', '### I-02 · título\n\n## Outra seção\n')
  fs.writeFileSync(arquivo, texto)
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), ['I-02: sem a linha **Commit:** `<hash>` · `<arquivo-chave>`'])
})

test('R7: cerca de código sem fechar é acusada (esconderia o resto do arquivo)', (t) => {
  const { dir, a, b } = historico(t)
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh']])
  const arquivo = path.join(dir, 'docs/incidentes.md')
  const texto = fs.readFileSync(arquivo, 'utf8').replace('### I-02 · título\n', '```bash\n### I-02 · título\n')
  fs.writeFileSync(arquivo, texto)
  const linha = texto.split('\n').indexOf('```bash') + 1
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), [
    `null: linha ${linha}: cerca de código sem fechar (o resto do arquivo não foi lido)`,
    'I-02: linha 6: linha da tabela sem entrada `### I-02`',
  ])
})

test('R7: linha da tabela sem entrada, entrada sem linha na tabela e tabela que diverge da entrada', (t) => {
  const { dir, a, b } = historico(t)
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-03', a, 'scripts/a.sh']], [['I-01', a, 'scripts/b.sh'], ['I-02', b, 'scripts/b.sh']])
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), [
    'I-02: linha 6: linha da tabela sem entrada `### I-02`',
    `I-01: a tabela (linha 5) diz \`${a}\` · \`scripts/b.sh\`, e a entrada, \`${a}\` · \`scripts/a.sh\``,
    'I-03: entrada sem linha na tabela-resumo',
  ])
})

test('R7: hash inexistente, curto demais ou que não é hexadecimal é acusado', (t) => {
  const { dir, a } = historico(t)
  const inexistente = a.startsWith('0') ? '1234567' : '0000000'
  escreverRegistro(dir, [['I-01', inexistente, 'scripts/a.sh'], ['I-02', a.slice(0, 6), 'scripts/a.sh'], ['I-03', 'zzzzzzz', 'scripts/a.sh']])
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), [
    `I-02: hash \`${a.slice(0, 6)}\` não tem de 7 a 40 caracteres hexadecimais`,
    'I-03: hash `zzzzzzz` não tem de 7 a 40 caracteres hexadecimais',
    `I-01: hash \`${inexistente}\` não resolve para um único commit (inexistente ou prefixo ambíguo)`,
  ])
})

test('R7: commit que não é ancestral de HEAD (outro ramo) é acusado', (t) => {
  const { dir, a } = historico(t)
  const principal = git(dir, 'rev-parse', '--abbrev-ref', 'HEAD')
  git(dir, 'checkout', '-q', '-b', 'lado')
  const lado = commitar(dir, { 'scripts/c.sh': 'c\n' }, 'c')
  git(dir, 'checkout', '-q', principal)
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-02', lado, 'scripts/c.sh']])
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), [`I-02: commit \`${lado}\` não é ancestral de HEAD`])
})

test('R7: arquivo-chave que o commit não altera é acusado (pelo nome citado, sem seguir renomeação)', (t) => {
  const { dir, a, b } = historico(t)
  git(dir, 'mv', 'scripts/a.sh', 'scripts/a2.sh')
  git(dir, 'commit', '-q', '-m', 'renomeia')
  const renomeia = git(dir, 'rev-parse', '--short=8', 'HEAD')
  escreverRegistro(dir, [['I-01', a, 'scripts/b.sh'], ['I-02', b, 'scripts/b.sh'], ['I-03', renomeia, 'scripts/a2.sh'], ['I-04', renomeia, 'scripts/a.sh']])
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), [`I-01: commit \`${a}\` não altera \`scripts/b.sh\``])
})

test('R7: clone raso avisa e não confere o histórico; o formato continua conferido', (t) => {
  const { dir, a, b } = historico(t)
  commitar(dir, { 'docs/incidentes.md': registro([['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh']], [['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh'], ['I-09', b, 'scripts/b.sh']]) }, 'registro')
  const raso = path.join(pastaVazia(t), 'raso')
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${dir}`, raso], { env: ambienteSemGit() })
  assert.equal(git(raso, 'rev-parse', '--is-shallow-repository'), 'true')
  assert.notEqual(spawnSync('git', ['-C', raso, 'cat-file', '-e', `${a}^{commit}`], { env: ambienteSemGit() }).status, 0, 'o commit a não está no clone raso')
  const r = incidentes.verificar(raso)
  assert.equal(r.raso, true)
  assert.equal(r.aviso, incidentes.AVISO_RASO)
  assert.deepEqual(achadosR7(r), ['I-09: linha 7: linha da tabela sem entrada `### I-09`'])
  const avisos = []
  const v = VERIFICACOES.find((x) => x.nome === 'incidentes')
  const linhasR7 = incidentes.coletar({ raiz: raso, projeto: '.', ids: v.ids, config: v.config, codigo: 0, saida: JSON.stringify(r), log: '', avisar: (x) => avisos.push(x) })
  assert.deepEqual(linhasR7.map((x) => `${x.id} ${x.arquivo}`), ['R7 docs/incidentes.md'])
  assert.deepEqual(avisos, [`R7 docs/incidentes.md  ${incidentes.AVISO_RASO}`])
  assert.deepEqual(achadosR7(incidentes.verificar(dir)), ['I-09: linha 7: linha da tabela sem entrada `### I-09`'], 'no repositório completo, o histórico confere')
})

test('R7: GIT_DIR, GIT_WORK_TREE e GIT_INDEX_FILE herdados de outro repositório não mudam o resultado', (t) => {
  const { dir, a, b } = historico(t)
  const outro = repoR7(t)
  commitar(outro, { 'x.txt': 'x\n' }, 'outro')
  escreverRegistro(dir, [['I-01', a, 'scripts/a.sh'], ['I-02', b, 'scripts/b.sh']])
  const env = { ...process.env, GIT_DIR: path.join(outro, '.git'), GIT_WORK_TREE: outro, GIT_INDEX_FILE: path.join(outro, '.git', 'index') }
  const r = spawnSync(process.execPath, [path.join(AQUI, 'incidentes.mjs'), '--raiz', dir], { encoding: 'utf8', env, cwd: outro })
  assert.equal(r.status, 0, r.stderr)
  const json = JSON.parse(r.stdout)
  assert.equal(json.entradas, 2)
  assert.deepEqual(json.achados, [])
})

test('R7: numa worktree, o histórico e o HEAD são os da worktree', (t) => {
  const { dir, a } = historico(t)
  const wt = path.join(pastaVazia(t), 'wt')
  git(dir, 'worktree', 'add', '-q', '-b', 'wt', wt)
  const soNaPrincipal = commitar(dir, { 'scripts/d.sh': 'd\n' }, 'd')
  escreverRegistro(wt, [['I-01', a, 'scripts/a.sh'], ['I-02', soNaPrincipal, 'scripts/d.sh']])
  assert.deepEqual(achadosR7(incidentes.verificar(wt)), [`I-02: commit \`${soNaPrincipal}\` não é ancestral de HEAD`])
})

test('R7: sem docs/incidentes.md é achado; fora de um repositório Git, o verificador falha', (t) => {
  const { dir } = historico(t)
  assert.deepEqual(achadosR7(incidentes.verificar(dir)).map((x) => x.split(' ilegível')[0]), ['null: docs/incidentes.md'])
  const solta = pastaVazia(t)
  escrever(solta, { 'docs/incidentes.md': registro([]) })
  assert.throws(() => incidentes.verificar(solta), /is-shallow-repository falhou/)
})

test('R7: coletor vira R7 no registro (com a entrada no detalhe) e, se o verificador não executou, R7 no próprio verificador', () => {
  const v = VERIFICACOES.find((x) => x.nome === 'incidentes')
  assert.deepEqual(v.ids, ['R7'])
  assert.equal(v.rapido, false)
  const base = { raiz: '/repo', projeto: '.', ids: v.ids, config: v.config, log: '', fontes: [], opcoes: {} }
  const saida = JSON.stringify({ achados: [{ entrada: 'I-02', motivo: 'entrada sem linha na tabela-resumo' }], aviso: null })
  const r = incidentes.coletar({ ...base, codigo: 0, saida })
  assert.deepEqual(r.map((x) => `${x.id} ${x.arquivo} | ${x.detalhe}`), ['R7 docs/incidentes.md | I-02: entrada sem linha na tabela-resumo'])
  assert.deepEqual(incidentes.coletar({ ...base, codigo: 1, saida: null }).map((x) => `${x.id} ${x.arquivo}`), ['R7 scripts/gates/incidentes.mjs'])
})

test('R7: o registro deste repositório passa', () => {
  assert.deepEqual(incidentes.verificar(RAIZ).achados, [])
})

// --- R5: fronteira da composição e das integrações (dependency-cruiser)

const regraDc = (nome) => createRequire(import.meta.url)(path.join(RAIZ, 'api/.dependency-cruiser.cjs')).forbidden.find((r) => r.name === nome)
const casa = (padroes, texto) => [padroes ?? []].flat().some((p) => new RegExp(p).test(texto))
function confere(padroes, sim, nao, rotulo) {
  for (const t of sim) assert.ok(casa(padroes, t), `${rotulo}: deveria casar ${t}`)
  for (const t of nao) assert.ok(!casa(padroes, t), `${rotulo}: não deveria casar ${t}`)
}

const R5 = ['r5-integracoes-so-na-composicao', 'r5-fabrica-prisma-so-na-composicao', 'r5-express-so-em-http', 'r5-composicao-sem-http-nem-jobs', 'r5-composicao-so-nas-entradas']

// O `from` de uma regra vale para o arquivo: casa `path` (se houver) e não casa `pathNot`.
const origem = (regra, arquivo) => (regra.from.path === undefined || casa(regra.from.path, arquivo)) && !casa(regra.from.pathNot, arquivo)
// A regra acusa o import de `arquivo` para `alvo`.
const acusa = (nome, arquivo, alvo) => {
  const regra = regraDc(nome)
  return origem(regra, arquivo) && casa(regra.to.path, alvo)
}

test('R5: as cinco regras existem, mapeadas para R5, e entram nos ids do depcruise da API (fora do --rapido)', () => {
  for (const n of R5) {
    assert.ok(regraDc(n), n)
    assert.equal(REGRAS_DC[n], 'R5')
  }
  const v = VERIFICACOES.find((x) => x.nome === 'depcruise-api')
  assert.ok(v.ids.includes('R5') && !v.rapido)
  for (const nome of ['supressao', 'agents-md']) assert.equal(VERIFICACOES.find((x) => x.nome === nome).rapido, false, nome)
})

// [quem importa, o que importa, alguma regra R5 acusa?]
const PARES_R5 = [
  // (a) integrações só pela composição (e por integrations/ e seus testes)
  ['src/wiring.ts', 'src/integrations/ai-client.ts', true],
  ['src/utils/zz.ts', 'src/integrations/ai-client.ts', true],
  ['src/services/x.ts', 'src/integrations/ai-client.ts', true],
  ['src/domain/x.ts', 'src/integrations/ai-client.ts', true],
  ['src/http/routes/x.ts', 'src/integrations/ai-client.ts', true],
  ['test/integration/x.test.ts', 'src/integrations/ai-client.ts', true],
  ['src/composition.ts', 'src/integrations/ai-client.ts', false],
  ['src/composition/index.ts', 'src/integrations/ai-client.ts', false],
  ['src/integrations/ai-client.test.ts', 'src/integrations/ai-client.ts', false],
  // (b) fábrica do cliente Prisma só na composição, em repositories/ e nos testes de integração
  ['src/composition2.ts', 'src/repositories/prisma.ts', true],
  ['src/jobs/x.ts', 'src/repositories/prisma.ts', true],
  ['src/services/x.ts', 'src/repositories/prisma', true],
  ['prisma/seed.ts', 'src/repositories/prisma.ts', true],
  ['src/composition.ts', 'src/repositories/prisma.ts', false],
  ['src/repositories/ticket-repository.ts', 'src/repositories/prisma.ts', false],
  ['test/integration/helpers.ts', 'src/repositories/prisma.ts', false],
  ['src/jobs/x.ts', 'src/repositories/prisma-extra.ts', false],
  // (c) express e multer (e tipos) só em src/http/
  ['src/composition.ts', 'express', true],
  ['src/composition2.ts', 'node_modules/express/index.js', true],
  ['src/jobs/x.ts', 'node_modules/@types/express/index.d.ts', true],
  ['src/domain/x.ts', 'express-serve-static-core', true],
  ['src/repositories/x.ts', 'multer', true],
  ['src/config/x.ts', 'node_modules/@types/multer/index.d.ts', true],
  ['src/main.ts', 'express', true],
  ['src/http/app.ts', 'express', false],
  ['src/http/routes/tickets.ts', 'multer', false],
  ['src/jobs/x.ts', 'express-validator', false],
  ['test/integration/x.ts', 'express', false],
  // (d) a composição não importa http/ nem jobs/; só main.ts e jobs/ importam a composição
  ['src/composition.ts', 'src/http/app.ts', true],
  ['src/composition/index.ts', 'src/jobs/triage-worker.ts', true],
  ['src/http/x.ts', 'src/composition.ts', true],
  ['src/services/x.ts', 'src/composition/index.ts', true],
  ['test/x.ts', 'src/composition.ts', true],
  ['src/main.ts', 'src/composition.ts', false],
  ['src/jobs/triage-worker.ts', 'src/composition.ts', false],
  ['src/composition.ts', 'src/services/ticket-service.ts', false],
  ['src/composition.ts', 'src/repositories/ticket-repository.ts', false],
  ['src/services/x.ts', 'src/compositions.ts', false],
  ['src/services/x.ts', 'src/composition-helpers.ts', false],
]

test('R5: pares de import, positivo e negativo, pelas regras reais da config', () => {
  for (const [de, para, esperado] of PARES_R5) {
    const quem = R5.filter((n) => acusa(n, de, para))
    assert.equal(quem.length > 0, esperado, `${de} -> ${para}: ${esperado ? 'deveria' : 'não deveria'} ser R5 (${quem.join(', ') || 'nenhuma regra'})`)
  }
})

// --- exemplos de violação e scripts/violacao.sh

const EXEMPLOS = path.join(RAIZ, 'gates/violacoes')
const campo = (texto, nome) => (new RegExp(`^${nome}=(.*)$`, 'm').exec(texto) ?? [])[1]

function modelos(pasta) {
  const out = []
  const andar = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) andar(p)
      else out.push(path.relative(path.join(pasta, 'arquivos'), p).split(path.sep).join('/'))
    }
  }
  andar(path.join(pasta, 'arquivos'))
  return out
}

// Só o exemplo da R7 acrescenta a um arquivo versionado: a regra é sobre docs/incidentes.md, que já existe.
const ACRESCENTAM = { R7: ['docs/incidentes.md'] }

test('exemplos: um por regra própria (R1 a R8), no formato do kit, arquivo novo (ou acréscimo, só na R7), citando o destino', () => {
  const regras = []
  for (const nome of fs.readdirSync(EXEMPLOS).sort()) {
    const pasta = path.join(EXEMPLOS, nome)
    const manifesto = fs.readFileSync(path.join(pasta, 'manifesto'), 'utf8')
    const regra = campo(manifesto, 'regra')
    const cita = campo(manifesto, 'cita')
    regras.push(regra)
    assert.ok(nome.startsWith(`${regra}-`), `${nome}: a pasta começa pelo ID`)
    const arquivos = modelos(pasta)
    assert.ok(arquivos.length > 0 && arquivos.every((f) => /\.(modelo|acrescimo)$/.test(f)), `${nome}: só *.modelo e *.acrescimo`)
    const novos = arquivos.filter((f) => f.endsWith('.modelo')).map((f) => f.replace(/\.modelo$/, ''))
    const acrescidos = arquivos.filter((f) => f.endsWith('.acrescimo')).map((f) => f.replace(/\.acrescimo$/, ''))
    assert.deepEqual(acrescidos, ACRESCENTAM[regra] ?? [], `${nome}: acréscimo só nos arquivos previstos`)
    assert.ok([...novos, ...acrescidos].includes(cita), `${nome}: cita ${cita} é um destino`)
    for (const d of novos) assert.ok(!fs.existsSync(path.join(RAIZ, d)), `${nome}: ${d} já existe (o exemplo tem de criar arquivo novo)`)
    for (const d of acrescidos) assert.ok(fs.statSync(path.join(RAIZ, d)).isFile(), `${nome}: ${d} tem de existir para receber o acréscimo`)
  }
  assert.deepEqual(regras, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8'])
})

test('exemplo da R7: o acréscimo deixa o registro real com R7, sem precisar do histórico, e com o histórico também', () => {
  const acrescimo = fs.readFileSync(path.join(EXEMPLOS, 'R7-entrada-sem-tabela-e-commit-errado/arquivos/docs/incidentes.md.acrescimo'), 'utf8')
  const texto = fs.readFileSync(path.join(RAIZ, 'docs/incidentes.md'), 'utf8') + acrescimo
  const { achados, conferiveis } = incidentes.conferirFormato(incidentes.analisar(texto))
  assert.deepEqual(achadosR7({ achados }), ['I-99: entrada sem linha na tabela-resumo'])
  if (!incidentes.raso(RAIZ)) {
    const doExemplo = conferiveis.filter((e) => e.id === 'I-99')
    assert.deepEqual(achadosR7({ achados: incidentes.conferirHistorico(RAIZ, doExemplo) }), ['I-99: commit `0282d08` não altera `README.md`'])
  }
})

function copiaComExemplo(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'violacao-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.mkdirSync(path.join(dir, 'scripts/lib'), { recursive: true })
  fs.copyFileSync(path.join(RAIZ, 'scripts/violacao.sh'), path.join(dir, 'scripts/violacao.sh'))
  fs.copyFileSync(path.join(RAIZ, 'scripts/lib/comum.sh'), path.join(dir, 'scripts/lib/comum.sh'))
  escrever(dir, {
    'gates/violacoes/R9-teste/manifesto': 'regra=R9\ncita=api/novo/fundo/x.ts\n',
    'gates/violacoes/R9-teste/arquivos/api/novo/fundo/x.ts.modelo': 'x\n',
    'gates/violacoes/R9-teste/arquivos/api/src/y.ts.modelo': 'y\n',
    'api/src/existente.ts': 'e\n',
  })
  const rodar = (...args) => spawnSync('bash', [path.join(dir, 'scripts/violacao.sh'), ...args], { encoding: 'utf8', cwd: os.tmpdir() })
  return { dir, rodar }
}

test('violacao.sh: aplicar cria arquivos e pastas; aplicar de novo recusa; desfazer remove tudo e as pastas novas', (t) => {
  const { dir, rodar } = copiaComExemplo(t)
  let r = rodar('r9', 'aplicar')
  assert.equal(r.status, 0, r.stderr)
  assert.equal(fs.readFileSync(path.join(dir, 'api/novo/fundo/x.ts'), 'utf8'), 'x\n')
  assert.ok(fs.existsSync(path.join(dir, 'api/src/y.ts')))
  r = rodar('R9', 'aplicar')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /recusado: api\/novo\/fundo\/x\.ts já existe/)
  r = rodar('R9', 'desfazer')
  assert.equal(r.status, 0, r.stderr)
  assert.ok(!fs.existsSync(path.join(dir, 'api/novo')), 'pasta criada pelo exemplo removida')
  assert.ok(!fs.existsSync(path.join(dir, 'api/src/y.ts')))
  assert.ok(fs.existsSync(path.join(dir, 'api/src/existente.ts')), 'pasta que já existia fica')
  assert.match(rodar('R9', 'desfazer').stdout, /nada a desfazer/)
})

test('violacao.sh: desfazer não apaga arquivo que difere do modelo; aplicar não toca em nada se um destino existe', (t) => {
  const { dir, rodar } = copiaComExemplo(t)
  escrever(dir, { 'api/src/y.ts': 'meu\n' })
  assert.equal(rodar('R9', 'aplicar').status, 1)
  assert.ok(!fs.existsSync(path.join(dir, 'api/novo')), 'recusa antes de criar qualquer coisa')
  const r = rodar('R9', 'desfazer')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /mantido api\/src\/y\.ts: difere do modelo/)
  assert.equal(fs.readFileSync(path.join(dir, 'api/src/y.ts'), 'utf8'), 'meu\n')
})

test('violacao.sh: rm que falha no desfazer avisa, sai com erro e mantém a anotação das pastas', (t) => {
  const { dir, rodar } = copiaComExemplo(t)
  assert.equal(rodar('R9', 'aplicar').status, 0)
  const fundo = path.join(dir, 'api/novo/fundo')
  fs.chmodSync(fundo, 0o555)
  let r
  try {
    r = rodar('R9', 'desfazer')
  } finally {
    fs.chmodSync(fundo, 0o755)
  }
  assert.equal(r.status, 1)
  assert.match(r.stderr, /mantido api\/novo\/fundo\/x\.ts: não foi possível apagá-lo/)
  assert.doesNotMatch(r.stdout, /nada a desfazer/)
  assert.ok(fs.existsSync(path.join(dir, '.balcao/violacoes/R9.pastas')), 'anotação mantida')
  const de_novo = rodar('R9', 'desfazer')
  assert.equal(de_novo.status, 0, de_novo.stderr)
  assert.ok(!fs.existsSync(path.join(dir, 'api/novo')), 'segunda tentativa limpa as pastas do exemplo')
  assert.ok(!fs.existsSync(path.join(dir, '.balcao/violacoes')))
})

test('violacao.sh: sem argumentos e --help mostram o uso e os exemplos; ID e ação desconhecidos são erro de uso', (t) => {
  const { rodar } = copiaComExemplo(t)
  const ajuda = rodar('--help')
  assert.equal(ajuda.status, 0)
  assert.match(ajuda.stdout, /uso: \.\/scripts\/violacao\.sh <ID> aplicar\|desfazer/)
  assert.match(ajuda.stdout, /R9 {2}R9-teste {2}-> cria api\/novo\/fundo\/x\.ts/)
  assert.equal(rodar().status, 2)
  const desconhecido = rodar('R98', 'aplicar')
  assert.equal(desconhecido.status, 2)
  assert.match(desconhecido.stderr, /não há exemplo de violação para a regra "R98"/)
  assert.match(desconhecido.stderr, /R9-teste/)
  assert.equal(rodar('R9', 'plantar').status, 2)
  assert.equal(rodar('R9').status, 2)
})

// Exemplo de acréscimo (como o da R7): texto ao fim de um arquivo que já existe.
function copiaComAcrescimo(t) {
  const { dir, rodar } = copiaComExemplo(t)
  escrever(dir, {
    'gates/violacoes/R98-acrescimo/manifesto': 'regra=R98\ncita=docs/registro.md\n',
    'gates/violacoes/R98-acrescimo/arquivos/docs/registro.md.acrescimo': '\n### I-99 · exemplo\n',
    'docs/registro.md': '# Registro\n\nlinha sem quebra no fim',
  })
  return { dir, rodar, registro: path.join(dir, 'docs/registro.md') }
}

test('violacao.sh: acréscimo vai para o fim do arquivo; aplicar de novo recusa; desfazer devolve os bytes de antes', (t) => {
  const { rodar, registro } = copiaComAcrescimo(t)
  const antes = fs.readFileSync(registro, 'utf8')
  let r = rodar('R98', 'aplicar')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /acrescentado ao fim de docs\/registro\.md/)
  assert.equal(fs.readFileSync(registro, 'utf8'), `${antes}\n### I-99 · exemplo\n`)
  r = rodar('R98', 'aplicar')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /já termina com o acréscimo/)
  r = rodar('R98', 'desfazer')
  assert.equal(r.status, 0, r.stderr)
  assert.equal(fs.readFileSync(registro, 'utf8'), antes)
  assert.match(rodar('R98', 'desfazer').stdout, /nada a desfazer/)
  assert.match(rodar('--help').stdout, /R98 {2}R98-acrescimo {2}-> acrescenta ao fim de docs\/registro\.md/)
})

test('violacao.sh: aplicar recusa se o trecho do exemplo já está no meio do arquivo', (t) => {
  const { rodar, registro } = copiaComAcrescimo(t)
  assert.equal(rodar('R98', 'aplicar').status, 0)
  fs.appendFileSync(registro, 'escrito depois\n')
  const depois = fs.readFileSync(registro, 'utf8')
  const r = rodar('R98', 'aplicar')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /já contém o trecho do exemplo .* retire-o à mão/)
  assert.equal(fs.readFileSync(registro, 'utf8'), depois)
})

test('violacao.sh: acréscimo editado depois não é cortado; arquivo inexistente recusa o aplicar', (t) => {
  const { rodar, registro } = copiaComAcrescimo(t)
  assert.equal(rodar('R98', 'aplicar').status, 0)
  fs.appendFileSync(registro, 'mais uma linha\n')
  const depois = fs.readFileSync(registro, 'utf8')
  const r = rodar('R98', 'desfazer')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /mantido docs\/registro\.md: o acréscimo do exemplo não está mais no fim/)
  assert.equal(fs.readFileSync(registro, 'utf8'), depois)
  fs.rmSync(registro)
  const recusa = rodar('R98', 'aplicar')
  assert.equal(recusa.status, 1)
  assert.match(recusa.stderr, /recusado: docs\/registro\.md não existe/)
  assert.ok(!fs.existsSync(registro))
})
