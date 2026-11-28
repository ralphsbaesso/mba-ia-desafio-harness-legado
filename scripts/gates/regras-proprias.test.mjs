// Testes das regras próprias que não são de lint: os verificadores R3 (supressao.mjs) e R4
// (agents-md.mjs) num repositório Git temporário, os padrões da R5 no dependency-cruiser, os exemplos
// de gates/violacoes/ e o scripts/violacao.sh. As regras R1, R2 e R6 (lint) estão em plugin-eslint.test.mjs.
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
import { REGRAS as REGRAS_DC } from './regras-depcruise.mjs'
import { VERIFICACOES } from './verificacoes.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const RAIZ = path.resolve(AQUI, '../..')

function repoTemporario(t, arquivos = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'regras-proprias-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  execFileSync('git', ['init', '-q', dir])
  escrever(dir, arquivos)
  return dir
}

function escrever(dir, arquivos) {
  for (const [rel, conteudo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), conteudo)
  }
}

const adicionar = (dir, ...rels) => execFileSync('git', ['-C', dir, 'add', '--', ...rels])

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

test('exemplos: um por regra própria (R1 a R6), no formato do kit, só arquivo novo, citando o arquivo criado', () => {
  const regras = []
  for (const nome of fs.readdirSync(EXEMPLOS).sort()) {
    const pasta = path.join(EXEMPLOS, nome)
    const manifesto = fs.readFileSync(path.join(pasta, 'manifesto'), 'utf8')
    const regra = campo(manifesto, 'regra')
    const cita = campo(manifesto, 'cita')
    regras.push(regra)
    assert.ok(nome.startsWith(`${regra}-`), `${nome}: a pasta começa pelo ID`)
    const arquivos = modelos(pasta)
    assert.ok(arquivos.length > 0 && arquivos.every((f) => f.endsWith('.modelo')), `${nome}: só *.modelo`)
    const destinos = arquivos.map((f) => f.replace(/\.modelo$/, ''))
    assert.ok(destinos.includes(cita), `${nome}: cita ${cita} é um destino`)
    for (const d of destinos) assert.ok(!fs.existsSync(path.join(RAIZ, d)), `${nome}: ${d} já existe (o exemplo tem de criar arquivo novo)`)
  }
  assert.deepEqual(regras, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'])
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
  const desconhecido = rodar('R7', 'aplicar')
  assert.equal(desconhecido.status, 2)
  assert.match(desconhecido.stderr, /não há exemplo de violação para a regra "R7"/)
  assert.match(desconhecido.stderr, /R9-teste/)
  assert.equal(rodar('R9', 'plantar').status, 2)
  assert.equal(rodar('R9').status, 2)
})
