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

const R1 = 'balcao/r1-sem-endereco-fixo'
const R2 = 'balcao/r2-prisma-client-so-em-repositorios'

test('R1 e R2 têm identificador próprio no mapa', () => {
  assert.equal(REGRAS[R1], 'R1')
  assert.equal(REGRAS[R2], 'R2')
})

const ENDERECOS_ACUSADOS = [
  "export const a = 'http://localhost:4000'",
  'export const a = "http://127.0.0.1:4000"',
  "export const a = 'http://0.0.0.0:4000'",
  "export const a = 'http://[::1]:4000'",
  "export const a = '::1'",
  "export const a = '/tmp/balcao/uploads'",
  "export const a = '/tmp'",
  "export const a = 'file:///tmp/x'",
  "export const a = 'LOCALHOST'",
  "export const a = 'api.localhost'",
  "export const a = 'http://127.1.2.3'",
  'export const a = `http://localhost:${4000}`',
  "export const a = `http://${'x'}localhost:3000`",
  "export const a = `http://local${''}host:3000`",
  "export const a = 'http://local' + 'host:4000'",
  "export const a = 'local\\x68ost'",
  "export type H = 'localhost'",
  "import x from '/tmp/x'\nexport const a = x",
]

test('R1: endereço fixo em literal, template e soma é acusado fora da config (api e web, inclusive teste e .tsx)', async () => {
  const lugares = [
    ['api', 'src/services/zz.ts'],
    ['api', 'src/services/zz.test.ts'],
    ['api', 'src/http/zz.ts'],
    ['api', 'src/configuracao/zz.ts'],
    ['web', 'src/pages/Zz.tsx'],
    ['web', 'src/api/zz.ts'],
  ]
  for (const [projeto, arquivo] of lugares) {
    for (const codigo of ENDERECOS_ACUSADOS) {
      assert.ok((await regras(projeto, arquivo, codigo)).includes(R1), `${projeto}/${arquivo}: não acusou: ${codigo}`)
    }
  }
  const jsx = 'export const A = () => <a href="http://localhost:4000">abrir</a>'
  assert.ok((await regras('web', 'src/pages/Zz.tsx', jsx)).includes(R1), 'atributo JSX')
  assert.ok((await regras('web', 'src/pages/Zz.tsx', 'export const A = () => <p>http://localhost:4000</p>')).includes(R1), 'texto JSX')
})

test('R1: comentário, nome parecido, tmp sem barra e a pasta de config não são acusados', async () => {
  for (const codigo of [
    '// a API fica em http://localhost:4000\nexport const a = 1',
    '/* /tmp/balcao/uploads e 127.0.0.1 */\nexport const a = 1',
    "export const a = 'localhostname'",
    "export const a = 'meulocalhost'",
    "export const a = 'tmp'",
    "export const a = './tmp/x'",
    "export const a = '/api/tmp/x'",
    "export const a = '/tmpx'",
    "export const a = '/var/tmp'",
    "export const a = '10.0.0.0'",
    "export const a = '127.0.0'",
    "export const a = 'Foo::1'",
    "export const a = 'host'",
  ]) {
    assert.ok(!(await regras('api', 'src/services/zz.ts', codigo)).includes(R1), `acusou: ${codigo}`)
  }
  assert.deepEqual(await regras('api', 'src/config/zz.ts', "export const a = 'http://localhost:4000'"), [])
  assert.deepEqual(await regras('web', 'src/config/zz.ts', "export const a = 'http://localhost:4000'"), [])
  assert.ok(!(await regras('api', 'test/integration/zz.test.ts', "export const a = 'http://localhost:4000'")).includes(R1), 'api/test fica fora')
})

const INSTANCIAS = [
  "import { PrismaClient } from '@prisma/client'\nexport const p = new PrismaClient()",
  "import { PrismaClient } from '@prisma/client'\nexport const p = new PrismaClient({ log: ['error'] })",
  "import { Prisma } from '@prisma/client'\nexport const p = new Prisma.PrismaClient()",
  "import * as pc from '@prisma/client'\nexport const p = new pc.PrismaClient()",
  "import { PrismaClient as Banco } from '@prisma/client'\nexport const p = new Banco()",
  "import { PrismaClient } from '@prisma/client'\nconst A = PrismaClient\nconst B = A\nexport const p = new B()",
  "const { PrismaClient: C } = require('@prisma/client')\nexport const p = new C()",
  "export const p = new (require('@prisma/client').PrismaClient)()",
  "import { PrismaClient } from '@prisma/client'\nexport class Banco extends PrismaClient {}",
  "import { Prisma } from '@prisma/client'\nexport const B = class extends Prisma.PrismaClient {}",
  "import { PrismaClient } from '@prisma/client'\nexport const p = new (PrismaClient as typeof PrismaClient)()",
]

test('R2: PrismaClient instanciado ou estendido fora de src/repositories/ é acusado (jobs, services, testes, http)', async () => {
  for (const arquivo of ['src/jobs/zz.ts', 'src/services/zz.test.ts', 'src/http/zz.ts', 'src/composition.ts', 'src/zz.ts']) {
    for (const codigo of INSTANCIAS) {
      assert.ok((await regras('api', arquivo, codigo)).includes(R2), `${arquivo}: não acusou: ${codigo}`)
    }
  }
})

test('R2: em src/repositories/, uso só como tipo, prisma/ e test/ não são acusados', async () => {
  for (const codigo of INSTANCIAS) {
    assert.ok(!(await regras('api', 'src/repositories/zz.ts', codigo)).includes(R2), `acusou em repositories: ${codigo}`)
  }
  for (const codigo of [
    "import type { PrismaClient } from '@prisma/client'\nexport type Banco = PrismaClient",
    "import type { PrismaClient } from '@prisma/client'\nexport const f = (p: PrismaClient) => p",
    "import { Prisma } from '@prisma/client'\nexport const e = new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: '1' })",
    'export const p = new Map()',
  ]) {
    assert.ok(!(await regras('api', 'src/services/zz.ts', codigo)).includes(R2), `acusou: ${codigo}`)
  }
  for (const arquivo of ['prisma/seed.ts', 'test/integration/zz.ts']) {
    assert.ok(!(await regras('api', arquivo, INSTANCIAS[0])).includes(R2), arquivo)
  }
})

const R6 = 'balcao/r6-erro-em-rota-so-por-domain-error'

// Um arquivo de rota com o handler dado (registrado por router.get) e, opcionalmente, código antes.
const rota = (handler, antes = '') =>
  `import { Router, Request, Response, NextFunction } from 'express'\nimport { asyncHandler } from '../errors'\n${antes}\nexport function createZzRoutes() {\n  const router = Router()\n  router.get('/', ${handler})\n  return router\n}\n`

// Requisito 8 da spec 18: um caso por forma do requisito 3.
const R6_ACUSA = {
  'literal 400+': '(_req, res) => { res.status(404).json({ error: "x" }) }',
  'literal 500 dentro de asyncHandler': 'asyncHandler(async (_req, res) => { res.status(500).json({}) })',
  variável: '(_req, res) => { const codigo = 404\n res.status(codigo).json({}) }',
  ternário: '(req, res) => { res.status(req.query.x ? 200 : 404).json({}) }',
  expressão: '(_req, res) => { res.status(400 + 4).json({}) }',
  sendStatus: '(_req, res) => { res.sendStatus(404) }',
  writeHead: '(_req, res) => { res.writeHead(500).end() }',
  colchete: "(_req, res) => { res['status'](404).json({}) }",
  'colchete com template': '(_req, res) => { res[`sendStatus`](404) }',
  'chamada opcional': '(_req, res) => { res.status?.(404).json({}) }',
  'através de as': '(_req, res) => { (res as Response).status(404).json({}) }',
  'statusCode =': '(_req, res) => { res.statusCode = 404\n res.json({}) }',
  'statusCode +=': '(_req, res) => { res.statusCode += 300\n res.end() }',
  alias: '(_req, res) => { const r = res\n r.status(404).json({}) }',
  'alias de alias por atribuição': '(_req, res) => { let a\n a = res\n const b = a\n b.sendStatus(500) }',
  'parâmetro com outro nome (reply)': 'asyncHandler(async (_pedido, reply) => { reply.status(422).json({}) })',
  desestruturação: '(_req, res) => { const { status } = res\n status(404) }',
  'desestruturação com novo nome': '(_req, res) => { const { statusCode: s } = res\n void s }',
  'desestruturação no parâmetro': '(_req, { sendStatus }: Response) => { sendStatus(404) }',
  'desestruturação com resto': '(_req, res) => { const { json, ...resto } = res\n void json\n void resto }',
  'encadeamento res.status(404).json(...)': '(_req, res) => { res.status(404).json({ error: "not_found", message: "x" }) }',
  'status depois de outro método': "(_req, res) => { res.set('X-A', '1').status(500).end() }",
  'método guardado': '(_req, res) => { const f = res.status.bind(res)\n f(404).end() }',
  'forma antiga res.json(status, corpo)': '(_req, res) => { res.json(500, { error: "x" }) }',
  'forma antiga res.send(404)': '(_req, res) => { res.send(404) }',
  'redirect com status de erro': "(_req, res) => { res.redirect(404, '/x') }",
  'tratador de erro (err, req, res, next)': '(_err: Error, _req: Request, res: Response, _next: NextFunction) => { res.status(500).json({}) }',
}

test('R6: cada forma de montar resposta de erro na rota é acusada (spec 18, requisitos 2, 3 e 8)', async () => {
  assert.equal(REGRAS[R6], 'R6')
  for (const [forma, handler] of Object.entries(R6_ACUSA)) {
    assert.ok((await regras('api', 'src/http/routes/zz.ts', rota(handler))).includes(R6), `não acusou: ${forma}`)
  }
})

test('R6: o objeto é achado pela posição em qualquer registro e por função do mesmo arquivo', async () => {
  const casos = {
    'router.use': rota('(_req, _res, next) => next()').replace("router.get('/', ", "router.use((_req, res) => { res.sendStatus(401) })\n  router.get('/', "),
    'router.route().post': rota('(_req, _res, next) => next()').replace("router.get('/', ", "router.route('/x').post((_req, res) => { res.status(409).end() })\n  router.get('/', "),
    'handler por nome': rota('falhar', 'function falhar(_req: Request, res: Response) {\n  res.status(500).end()\n}'),
    'handler por const embrulhado': rota('h', 'const h = asyncHandler(async (_q, s) => { s.status(500).end() })'),
    'handler em lista': rota('[(_req: Request, _res: Response, next: NextFunction) => next(), (_q: Request, s: Response) => { s.sendStatus(503) }]'),
    'helper do mesmo arquivo': rota('(_req, res) => { negar(res) }', 'function negar(r: { sendStatus(n: number): unknown }) {\n  r.sendStatus(403)\n}'),
    'parâmetro tipado Response fora de handler': rota('(_req, res) => { res.json({}) }', 'export function erro(s: Response) {\n  s.status(400).end()\n}'),
    'Response importado com outro nome': "import type { Response as Resp } from 'express'\nexport const f = (x: Resp) => x.status(418).end()\n",
    'express.Response do import padrão': "import express from 'express'\nexport function falha(x: express.Response) {\n  x.sendStatus(500)\n}\n",
    'Express.Response global': 'export function falha(x: Express.Response) {\n  x.statusCode = 500\n}\n',
  }
  for (const [forma, codigo] of Object.entries(casos)) {
    assert.ok((await regras('api', 'src/http/routes/zz.ts', codigo)).includes(R6), `não acusou: ${forma}`)
  }
})

test('R6: sucesso, corpo e o mesmo código fora de src/http/routes/ não são acusados', async () => {
  for (const handler of [
    'asyncHandler(async (_req, res) => { res.status(201).json({ id: 1 }) })',
    '(_req, res) => { res.status(204).end() }',
    '(_req, res) => { res.json({ ok: true }) }',
    "(_req, res) => { res.setHeader('Content-Type', 'text/plain')\n res.sendFile('/x') }",
    "(_req, res) => { res.redirect(302, '/x') }",
    "(_req, res) => { res.send('texto') }",
    '(_req, res) => { res.sendStatus(200) }',
    '(_req, res) => { const r = res\n r.status(200).json({ statusCode: r.statusCode }) }',
    "(_req, res) => { res.set('X-A', '1').status(201).json({}) }",
    "asyncHandler(async () => { throw new Error('x') })",
    '(req, res) => { res.json(req.params) }',
  ]) {
    assert.ok(!(await regras('api', 'src/http/routes/zz.ts', rota(handler))).includes(R6), `acusou: ${handler}`)
  }
  // Objeto que não é a resposta, mesmo com `status`: primeiro parâmetro, objeto qualquer, outra chamada.
  for (const codigo of [
    rota('(req, res) => { res.json({ s: req.query.status }) }'),
    rota('(_req, res) => { res.json([{ status: 1 }].map((t, i) => ({ ...t, i }))) }'),
    "export const f = (t: { status: string }, u: { status(n: number): void }) => { u.status(500)\n return t.status }\n",
  ]) {
    assert.ok(!(await regras('api', 'src/http/routes/zz.ts', codigo)).includes(R6), `acusou: ${codigo}`)
  }
  // O `Response` global do fetch (sem import do express) não é o objeto de resposta da rota.
  for (const arquivo of ['src/http/routes/zz.ts', 'src/http/routes/zz.test.ts']) {
    const fetch = 'export async function ler(r: Response) {\n  return r.status === 503 ? r.statusText : (await r.json()).status\n}\n'
    assert.ok(!(await regras('api', arquivo, fetch)).includes(R6), `acusou o Response do fetch em ${arquivo}`)
  }
  // Fora de routes/: middleware de autenticação e tratador de erros respondem por conta própria.
  for (const arquivo of ['src/http/errors.ts', 'src/http/middlewares/zz.ts', 'src/http/zz.ts', 'src/services/zz.ts']) {
    assert.ok(!(await regras('api', arquivo, rota(R6_ACUSA['literal 400+']))).includes(R6), `acusou fora de routes/: ${arquivo}`)
  }
  // E o teste de rota em routes/ também é rota: vale a regra.
  assert.ok((await regras('api', 'src/http/routes/zz.test.ts', rota(R6_ACUSA['literal 400+']))).includes(R6))
})

const R8 = 'balcao/r8-sem-assercao-que-burla-o-tipo'

// Spec 23, requisito 3: cada forma que cala o compilador.
const R8_ACUSA = {
  'as never': 'export const a = 1 as never',
  'as never em argumento': 'declare function f(x: string): void\nf(1 as never)',
  'as (never) com parênteses no tipo': 'export const a = 1 as (never)',
  '<never>x': 'export const a = <never>1',
  'as unknown as T': 'export const a = 1 as unknown as string',
  '(x as unknown) as T': 'export const a = (1 as unknown) as string',
  '<T><unknown>x': 'export const a = <string><unknown>1',
  '<T>(x as unknown)': 'export const a = <string>(1 as unknown)',
  '(<unknown>x) as T': 'export const a = (<unknown>1) as string',
  'satisfies no meio': 'export const a = ((1 as unknown) satisfies unknown) as string',
  'não nulo no meio': 'export const a = (1 as unknown)! as string',
  'vírgula no meio': 'declare const b: number\nexport const a = (b, 1 as unknown) as string',
  'aninhada em parênteses duplos': 'export const a = ((((1 as unknown))) as string)',
  'objeto falso de teste': 'class S { private x = 1\n  f() { return this.x } }\nexport const s = { f: () => 2 } as unknown as S',
  'as unknown as never': 'export const a = 1 as unknown as never',
  'unknown[] por dentro': "export const a = ['x'] as unknown[] as number[]",
  'Array<unknown> por dentro': "export const a = ['x'] as Array<unknown> as number[]",
  'ReadonlyArray<unknown> por dentro': "export const a = ['x'] as ReadonlyArray<unknown> as readonly number[]",
  'readonly unknown[] por dentro': "export const a = ['x'] as readonly unknown[] as readonly number[]",
  '<T[]><unknown[]>x': "export const a = <number[]><unknown[]>['x']",
  'never em intersecção': "export const a = 'x' as string & never",
  'typeof x & never': "const b = 'x'\nexport const a = b as typeof b & never",
  '<T & never>x': "export const a = <string & never>'x'",
}

test('R8: cada forma de asserção que burla o compilador é acusada (spec 23, requisito 3)', async () => {
  assert.equal(REGRAS[R8], 'R8')
  for (const [forma, codigo] of Object.entries(R8_ACUSA)) {
    assert.ok((await regras('api', 'src/services/zz.ts', codigo)).includes(R8), `não acusou: ${forma}`)
  }
})

test('R8: vale em todo arquivo que o lint cobre, nos dois projetos (código, teste, .tsx, config, prisma/, test/)', async () => {
  const codigo = R8_ACUSA['as unknown as T']
  for (const [projeto, arquivo] of [
    ['api', 'src/services/zz.test.ts'],
    ['api', 'src/http/routes/zz.ts'],
    ['api', 'src/config/zz.ts'],
    ['api', 'src/repositories/zz.ts'],
    ['api', 'prisma/zz.ts'],
    ['api', 'test/integration/zz.test.ts'],
    ['web', 'src/pages/Zz.tsx'],
    ['web', 'src/api/zz.test.ts'],
    ['web', 'src/config/zz.ts'],
    ['web', 'vite.config.ts'],
  ]) {
    assert.ok((await regras(projeto, arquivo, codigo)).includes(R8), `não acusou em ${projeto}/${arquivo}`)
  }
  assert.ok((await regras('web', 'src/pages/Zz.tsx', 'export const A = () => <b>{1 as never}</b>')).includes(R8), 'as never em JSX')
})

test('R8: as const, as unknown e as unknown[] sozinhos, never[], as T simples, satisfies, texto e comentário não são acusados; as any fica com G2', async () => {
  for (const codigo of [
    "export const a = ['x', 'y'] as const",
    'export const a = 1 as unknown',
    'export const a = <unknown>1',
    "export const a = (JSON.parse('1') as unknown) satisfies unknown",
    "export const a = 'x' as string",
    'declare const b: string | number\nexport const a = b as string',
    'export const a = (1 as number) as number',
    'export const a = [] as never[]',
    'export const a = [] as Array<never>',
    "export const a = ['x'] as unknown[]",
    "export const a = ['x'] as readonly unknown[]",
    "export const a = (['x'] as string[]) as readonly string[]",
    "export const a = 'x' as string & { marca: 1 }",
    'export const a: Record<string, never> = {}',
    'export const a = { x: 1 } satisfies { x: number }',
    "export const a = 'x as never e y as unknown as T'",
    'export const a = `<never>x`',
    '// x as never\n/* y as unknown as T */\nexport const a = 1',
    'export function f(x: unknown): x is never { return false }',
    'export type T = unknown extends never ? 1 : 2',
  ]) {
    assert.ok(!(await regras('api', 'src/services/zz.ts', codigo)).includes(R8), `acusou: ${codigo}`)
  }
  const comAny = await regras('api', 'src/services/zz.ts', 'export const a = 1 as any')
  assert.ok(!comAny.includes(R8) && comAny.includes('@typescript-eslint/no-explicit-any'), '`as any` é G2, não R8')
  assert.equal(REGRAS['@typescript-eslint/no-explicit-any'], 'G2')
})
