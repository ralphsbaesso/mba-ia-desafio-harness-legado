// Testes das regras próprias do ESLint (plugin-eslint.mjs) pela config real de cada projeto: o que
// a regra acusa, o que não acusa e a exceção da pasta de config. Rodar: node --test scripts/gates/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { REGRAS } from './regras-eslint.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const G5 = 'balcao/g5-ambiente-so-na-config'
const G6 = 'balcao/g6-servico-sem-express-global'

function eslintDe(projeto) {
  const { ESLint } = createRequire(path.join(RAIZ, projeto, 'package.json'))('eslint')
  return new ESLint({ cwd: path.join(RAIZ, projeto) })
}
const eslints = { api: eslintDe('api'), web: eslintDe('web') }

async function regras(projeto, arquivo, codigo) {
  const [r] = await eslints[projeto].lintText(codigo, { filePath: path.join(RAIZ, projeto, arquivo) })
  const fatal = r.messages.find((m) => m.fatal)
  assert.ok(!fatal, `${arquivo}: ${fatal?.message}`)
  return r.messages.map((m) => m.ruleId)
}

test('G5 e G6 têm identificador próprio, distinto das regras de G2', () => {
  assert.equal(REGRAS[G5], 'G5')
  assert.equal(REGRAS[G6], 'G6')
})

const ACUSA_API = [
  'export const a = process.env.X',
  "export const a = process['env'].X",
  'const { env } = process\nexport const a = env',
  'const p = process\nexport const a = p',
  'export const a = process?.env',
  'export type T = typeof process',
  "import p from 'node:process'\nexport const a = p",
  "import { env } from 'process'\nexport const a = env",
  "import * as p from 'process'\nexport const a = p",
  "export * from 'node:process'",
  "export { env } from 'process'",
  "export const a = require('process')",
  "export const f = () => import('node:process')",
  "export type P = typeof import('process')",
  "import p = require('node:process')\nexport const a = p",
  'export const a = globalThis.process.env.X',
  "export const a = globalThis['process']",
  'export const a = globalThis[`process`]',
  'export const a = global.process',
  'export const a = globalThis.globalThis.process',
  'export const a = globalThis?.process',
  'const g = globalThis\nexport const a = g',
  'const { process: p } = globalThis\nexport const a = p',
  "const k = 'process'\nexport const a = globalThis[k]",
  'export function f(process: number) { return process }',
]

test('G5 na API: toda forma de alcançar process fora de src/config/ é acusada (services, jobs, http)', async () => {
  for (const pasta of ['src/services', 'src/jobs', 'src/http/rotas', 'src/.oculto', 'src']) {
    for (const codigo of ACUSA_API) {
      assert.ok((await regras('api', `${pasta}/zz.ts`, codigo)).includes(G5), `${pasta}: não acusou: ${codigo}`)
    }
  }
})

test('G5 na API: nome de propriedade e membro inofensivo de globalThis não são acusados', async () => {
  for (const codigo of [
    'export const f = (o: { process: number }) => o.process',
    'export const o = { process: 1 }',
    'export class C {\n  process = 1\n}',
    'export interface I {\n  process: string\n}',
    'export const t = globalThis.setTimeout',
    "export const t = globalThis['setTimeout']",
  ]) {
    assert.ok(!(await regras('api', 'src/services/zz.ts', codigo)).includes(G5), `acusou: ${codigo}`)
  }
})

test('G5: a pasta de config de cada lado é a exceção (e só ela)', async () => {
  assert.deepEqual(await regras('api', 'src/config/zz.ts', 'export const a = process.env.X'), [])
  assert.deepEqual(await regras('web', 'src/config/zz.ts', 'export const a = import.meta.env.X'), [])
  for (const [projeto, codigo] of [
    ['api', 'export const a = process.env.X'],
    ['web', 'export const a = import.meta.env.X'],
  ]) {
    for (const arquivo of ['src/configuracao/zz.ts', 'src/services/config/zz.ts', 'src/config.ts']) {
      assert.ok((await regras(projeto, arquivo, codigo)).includes(G5), `${projeto} ${arquivo}`)
    }
  }
})

test('G5 no front: todo import.meta fora de src/config/ é acusado, inclusive em .tsx', async () => {
  for (const codigo of [
    'export const a = import.meta.env.VITE_X',
    'const { env } = import.meta\nexport const a = env',
    'export const a = import.meta?.env',
    "export const a = import.meta['env']",
    'export const a = import.meta',
  ]) {
    for (const arquivo of ['src/zz.ts', 'src/pages/Zz.tsx', 'src/api/zz.ts']) {
      assert.ok((await regras('web', arquivo, codigo)).includes(G5), `${arquivo}: não acusou: ${codigo}`)
    }
  }
})

test('G6 no lint: toda referência ao namespace global Express em serviço é acusada; fora de services, não', async () => {
  for (const codigo of [
    'export type F = Express.Multer.File',
    'export type R = Express.Request',
    'export interface I extends Express.Request {\n  a: 1\n}',
    'export class K implements Express.Request {}',
    'export interface I extends Express.Multer.File {\n  a: 1\n}',
    'export type L = Array<Express.Request>',
  ]) {
    assert.ok((await regras('api', 'src/services/zz.ts', codigo)).includes(G6), `não acusou: ${codigo}`)
    assert.ok(!(await regras('api', 'src/http/zz.ts', codigo)).includes(G6), `acusou fora de services: ${codigo}`)
  }
  for (const codigo of ['export const f = (o: { Express: number }) => o.Express', 'export const o = { Express: 1 }']) {
    assert.ok(!(await regras('api', 'src/services/zz.ts', codigo)).includes(G6), `acusou nome de propriedade: ${codigo}`)
  }
})

test('G5: `declare global { ... }` não é uso de global (tipar req.user, Window)', async () => {
  const api = 'export {}\ndeclare global {\n  namespace Express {\n    interface Request {\n      userId?: number\n    }\n  }\n}\n'
  assert.deepEqual(await regras('api', 'src/http/types.d.ts', api), [])
  const web = 'export {}\ndeclare global {\n  interface Window {\n    __x?: number\n  }\n}\n'
  assert.deepEqual(await regras('web', 'src/utils/gl.d.ts', web), [])
  // mas `global` como referência continua acusado
  assert.ok((await regras('api', 'src/http/zz.ts', 'export const g = global')).includes(G5))
})

const G10 = 'balcao/g10-sem-tag-que-esconde-export'

test('G10 no lint: @public, @beta e @alias em comentário acusados em api/ (src, prisma, test) e web/', async () => {
  assert.equal(REGRAS[G10], 'G10')
  const codigos = [
    '/** @public */\nexport const a = 1',
    '/**\n * Soma.\n * @beta\n */\nexport function f() {}',
    '/* @alias */\nexport type T = string',
    '// @public\nexport const a = 1',
    'export const a = 1 // @beta',
    'export enum E {\n  /** @public */\n  A = 1,\n}',
    '/** @public. */\nexport const a = 1',
  ]
  const lugares = [
    ['api', 'src/services/zz.ts'],
    ['api', 'src/config/zz.ts'],
    ['api', 'prisma/zz.ts'],
    ['api', 'test/integration/zz.test.ts'],
    ['web', 'src/pages/Zz.tsx'],
    ['web', 'src/api/zz.ts'],
    ['web', 'src/zz.d.ts'],
  ]
  for (const [projeto, arquivo] of lugares) {
    for (const codigo of codigos) {
      assert.ok((await regras(projeto, arquivo, codigo)).includes(G10), `${projeto}/${arquivo}: não acusou: ${codigo}`)
    }
  }
})

test('G10 no lint: outras tags, nomes parecidos e texto fora de comentário não são acusados', async () => {
  for (const codigo of [
    '/** @internal */\nexport const a = 1',
    '/** @publicidade @Public @betas @alias_x */\nexport const a = 1',
    "export const email = 'x@public.com'",
    '/** @param a valor */\nexport const f = (a: number) => a',
  ]) {
    assert.ok(!(await regras('api', 'src/services/zz.ts', codigo)).includes(G10), `acusou: ${codigo}`)
  }
})
