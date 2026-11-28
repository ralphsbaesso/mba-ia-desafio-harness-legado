// Testes do teste de contrato do front, sem cópia no ar (a API é um servidor falso local). Os casos
// com o compilador usam o `tsc` de web/node_modules (instalado pela subida ou pelos gates) contra
// tipos de exemplo numa pasta temporária; sem ele, são pulados com o motivo.
// Rodar: node --test scripts/contrato-front/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { coletarRespostas, conferir, gerarArquivo, lerApiUrl, lerResultado, literal } from './contrato-front.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const WEB = path.resolve(AQUI, '..', '..', 'web')
const SEM_TSC = !fs.existsSync(path.join(WEB, 'node_modules', '.bin', 'tsc')) && 'web/node_modules/.bin/tsc não existe: rode ./scripts/up.sh antes'

test('literal: string com as const; número, booleano e null como JSON; array e objeto mutáveis', () => {
  assert.equal(literal('open'), '"open" as const')
  assert.equal(literal('aspas " e \\'), '"aspas \\" e \\\\" as const')
  assert.equal(literal(3), '3')
  assert.equal(literal(true), 'true')
  assert.equal(literal(null), 'null')
  assert.equal(literal([]), '[]')
  assert.equal(literal({}), '{}')
  assert.equal(literal({ a: [1, 'x'], 'b-c': { d: null } }), [
    '{',
    '  "a": [',
    '    1,',
    '    "x" as const,',
    '  ],',
    '  "b-c": {',
    '    "d": null,',
    '  },',
    '}',
  ].join('\n'))
  assert.throws(() => literal(undefined), /sem forma JSON/)
})

test('literal: número não finito e chave __proto__ são erro claro, com o caminho do valor', () => {
  assert.throws(() => literal({ a: [Infinity] }), /número não finito em resposta\.a\[0\]/)
  assert.throws(() => literal(JSON.parse('{"x": {"__proto__": 1}}')), /chave "__proto__" em resposta\.x/)
})

test('gerarArquivo: importa só tipos, um import por módulo, e marca as linhas de cada bloco', () => {
  const { texto, blocos } = gerarArquivo(
    [
      { nome: 'login', rota: 'POST /api/auth/login', tipo: 'LoginResponse', resposta: { token: 't' } },
      { nome: 'me', rota: 'GET /api/auth/me', tipo: 'User', resposta: { id: 'u' } },
      { nome: 'stats', rota: 'GET /api/stats', tipo: 'Stats', resposta: {} },
    ],
    (tipo) => (tipo === 'Stats' ? '../web/src/api/stats' : '../web/src/api/auth'),
  )
  const linhas = texto.split('\n')
  assert.deepEqual(
    linhas.filter((l) => l.startsWith('import')),
    ['import type { LoginResponse, User } from "../web/src/api/auth"', 'import type { Stats } from "../web/src/api/stats"'],
  )
  assert.equal(blocos.length, 3)
  for (const [i, b] of blocos.entries()) {
    assert.match(linhas[b.inicio - 1], new RegExp(`^// ${b.nome}: `))
    assert.equal(linhas[b.fim - 1], `export const conferencia${i}: ${b.tipo} = resposta${i}`)
  }
  // A resposta vai para uma variável sem anotação antes de ser atribuída ao tipo.
  assert.match(texto, /const resposta0 = \{\n {2}"token": "t" as const,\n\}\nexport const conferencia0: LoginResponse = resposta0/)
})

test('lerResultado: erro do arquivo gerado vai para a conferência da linha; o resto fica em outros', () => {
  const blocos = [
    { nome: 'login', rota: 'POST /api/auth/login', tipo: 'LoginResponse', inicio: 5, fim: 9 },
    { nome: 'criação', rota: 'POST /api/tickets', tipo: 'Ticket', inicio: 11, fim: 20 },
  ]
  const saida = [
    "/x/.balcao/contrato-front-a/contrato.ts(20,14): error TS2322: Type '{ title: \"t\"; }' is not assignable to type 'Ticket'.",
    "  Types of property 'title' are incompatible.",
    "    Type 'string' is not assignable to type 'number'.",
    "/x/web/src/api/client.ts(3,1): error TS2304: Cannot find name 'naoExiste'.",
    "error TS5083: Cannot read file '/x/web/tsconfig.json'.",
    '',
  ].join('\n')
  const r = lerResultado(saida, '/x/.balcao/contrato-front-a/contrato.ts', blocos)
  assert.equal(r.divergencias.length, 1)
  assert.equal(r.divergencias[0].nome, 'criação')
  assert.match(r.divergencias[0].erro, /^TS2322: .*\n {2}Types of property 'title' are incompatible\.\n {2}Type 'string'/)
  assert.equal(r.outros.length, 2)
  assert.match(r.outros[0], /client\.ts\(3\): TS2304/)
  assert.match(r.outros[1], /TS5083/)
  assert.deepEqual(lerResultado('', '/x/contrato.ts', blocos), { divergencias: [], outros: [] })
})

test('lerApiUrl: falta, não é endereço, host que não é local; devolve a origem', () => {
  assert.throws(() => lerApiUrl({}), /falta API_URL/)
  assert.throws(() => lerApiUrl({ API_URL: '  ' }), /falta API_URL/)
  assert.throws(() => lerApiUrl({ API_URL: 'nada' }), /não é um endereço/)
  for (const remoto of ['http://exemplo.com', 'http://10.0.0.5:4000', 'http://localhost.exemplo.com', 'http://user@exemplo.com']) {
    assert.throws(() => lerApiUrl({ API_URL: remoto }), /envia as senhas da seed e cria dados, por isso só roda contra a cópia local/)
  }
  assert.equal(lerApiUrl({ API_URL: 'http://localhost:4000/' }), 'http://localhost:4000')
  assert.equal(lerApiUrl({ API_URL: 'http://127.0.0.1:4000' }), 'http://127.0.0.1:4000')
  assert.equal(lerApiUrl({ API_URL: 'http://[::1]:4000' }), 'http://[::1]:4000')
})

test('sem API_URL a linha de comando sai com 2 e mostra o uso', () => {
  const env = { ...process.env }
  delete env.API_URL
  const r = spawnSync(process.execPath, [path.join(AQUI, 'contrato-front.mjs')], { encoding: 'utf8', env })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /falta API_URL/)
  assert.match(r.stderr, /uso: API_URL=<API> node scripts\/contrato-front\/contrato-front\.mjs/)
})

test('host remoto na linha de comando: erro de uso (2), com o motivo', () => {
  const r = spawnSync(process.execPath, [path.join(AQUI, 'contrato-front.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, API_URL: 'http://exemplo.com' },
  })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /API_URL aponta para "exemplo\.com": o script envia as senhas da seed e cria dados/)
})

// API falsa: responde as rotas do coletor com formas mínimas; `trocar[rota]` muda uma resposta.
async function apiFalsa(t, trocar = {}) {
  const chamado = { id: 'c1', title: 't', status: 'open' }
  const respostas = {
    'GET /api/health': [200, { status: 'ok' }],
    'POST /api/auth/login': [200, { token: 'eyJ.segredo.assinatura', user: { id: 'u1', role: 'customer' } }],
    'GET /api/auth/me': [200, { id: 'u1' }],
    'POST /api/tickets': [201, chamado],
    'POST /api/tickets/c1/replies': [201, { id: 'r1' }],
    'POST /api/tickets/c1/attachments': [201, { id: 'a1' }],
    'GET /api/tickets?page=1': [200, { items: [chamado], page: 1, pageSize: 20, total: 1 }],
    'GET /api/tickets/c1': [200, { ...chamado, replies: [{ id: 'r1' }], attachments: [{ id: 'a1' }] }],
    'GET /api/stats': [200, { byStatus: { open: 1 } }],
    ...trocar,
  }
  const s = http.createServer((req, res) => {
    req.resume()
    req.on('end', () => {
      const [status, corpo] = respostas[`${req.method} ${req.url}`] ?? [404, { error: 'not_found' }]
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(corpo))
    })
  })
  await new Promise((resolve) => s.listen({ host: '127.0.0.1', port: 0 }, resolve))
  t.after(() => s.close())
  return { url: `http://127.0.0.1:${s.address().port}` }
}

test('coletor: as 8 respostas, e o token do login não chega ao texto gerado', async (t) => {
  const api = await apiFalsa(t)
  const conferencias = await coletarRespostas(api.url)
  assert.deepEqual(conferencias.map((c) => c.tipo), ['LoginResponse', 'User', 'Ticket', 'Reply', 'Attachment', 'TicketPage', 'TicketDetail', 'Stats'])
  const { texto } = gerarArquivo(conferencias, () => './tipos')
  assert.doesNotMatch(texto, /eyJ|segredo/)
  assert.match(texto, /"token": "<token do login, omitido do arquivo>" as const/)
})

test('coletor: listagem vazia é erro (array vazio não valida item, por isso o coletor exige não vazio)', async (t) => {
  const api = await apiFalsa(t, { 'GET /api/tickets?page=1': [200, { items: [], page: 1, pageSize: 20, total: 0 }] })
  await assert.rejects(coletarRespostas(api.url), /GET \/api\/tickets\?page=1 veio sem itens/)
})

test('coletor: resposta sem token ou sem id nomeia o campo e a rota', async (t) => {
  const semToken = await apiFalsa(t, { 'POST /api/auth/login': [200, { user: { id: 'u1' } }] })
  await assert.rejects(coletarRespostas(semToken.url), /POST \/api\/auth\/login veio sem o campo "token"/)
  const semId = await apiFalsa(t, { 'POST /api/tickets': [201, { title: 't' }] })
  await assert.rejects(coletarRespostas(semId.url), /POST \/api\/tickets veio sem o campo "id"/)
})

test('coletor: redirecionamento não é seguido', async (t) => {
  const s = http.createServer((req, res) => {
    res.writeHead(302, { Location: 'http://exemplo.com/api/health' })
    res.end()
  })
  await new Promise((resolve) => s.listen({ host: '127.0.0.1', port: 0 }, resolve))
  t.after(() => s.close())
  await assert.rejects(coletarRespostas(`http://127.0.0.1:${s.address().port}`), /não respondeu a GET \/api\/health/)
})

test('tsc que sai com código diferente de 0 sem erro reconhecível é falha, nunca sucesso', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'contrato-front-teste-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const r = conferir([{ nome: 'me', rota: 'GET /api/auth/me', tipo: 'User', resposta: { id: 'u' } }], {
    pasta,
    web: WEB,
    importarDe: () => './tipos',
    compilar: () => ({ codigo: 2, saida: 'algo que não é erro do tsc\n' }),
  })
  assert.deepEqual(r.divergencias, [])
  assert.equal(r.outros.length, 1)
  assert.match(r.outros[0], /tsc saiu com 2 sem erro reconhecível/)
})

test('API que não responde: erro que diz o endereço', async () => {
  const fechado = http.createServer()
  await new Promise((resolve) => fechado.listen({ host: '127.0.0.1', port: 0 }, resolve))
  const porta = fechado.address().port
  await new Promise((resolve) => fechado.close(resolve))
  await assert.rejects(coletarRespostas(`http://127.0.0.1:${porta}`), new RegExp(`a API em http://127.0.0.1:${porta} não respondeu a GET /api/health`))
})

// --- Com o compilador de verdade --------------------------------------------------------------------

const TIPOS = `export type Status = 'open' | 'in_progress' | 'resolved'
export type Item = {
  id: string
  status: Status
  nota: number | null
  apelido?: string
  quando: string
  tags: string[]
  filhos: { id: string; status: Status }[]
}
`

const BASE = {
  id: 'i1',
  status: 'open',
  nota: null,
  quando: '2026-11-28T13:42:46.689Z',
  tags: [],
  filhos: [{ id: 'f1', status: 'resolved' }],
}

function compilar(t, respostas) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'contrato-front-teste-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  fs.writeFileSync(path.join(pasta, 'tipos.ts'), TIPOS)
  const conferencias = respostas.map((resposta, i) => ({ nome: `caso${i}`, rota: `GET /caso${i}`, tipo: 'Item', resposta }))
  return conferir(conferencias, { pasta, web: WEB, importarDe: () => './tipos' })
}

test('tsc: união de literais, null, data em string, opcional ausente, array vazio e campo a mais passam', { skip: SEM_TSC }, (t) => {
  const r = compilar(t, [
    BASE,
    { ...BASE, status: 'in_progress', nota: 7, apelido: 'x', tags: ['a'], extra: 'campo a mais', filhos: [{ id: 'f', status: 'open', outro: 1 }] },
  ])
  assert.deepEqual({ divergencias: r.divergencias, outros: r.outros }, { divergencias: [], outros: [] })
})

test('tsc: campo que o tipo declara e a resposta não traz falha, citando o campo', { skip: SEM_TSC }, (t) => {
  const semQuando = { ...BASE }
  delete semQuando.quando
  const r = compilar(t, [BASE, semQuando])
  assert.deepEqual(r.outros, [])
  assert.deepEqual(r.divergencias.map((d) => d.nome), ['caso1'])
  assert.match(r.divergencias[0].erro, /Property 'quando' is missing/)
})

test('tsc: primitivo diferente falha, citando o campo (também dentro de array)', { skip: SEM_TSC }, (t) => {
  const r = compilar(t, [{ ...BASE, nota: '7' }, { ...BASE, filhos: [{ id: 2, status: 'open' }] }])
  assert.deepEqual(r.outros, [])
  assert.deepEqual(r.divergencias.map((d) => d.nome), ['caso0', 'caso1'])
  assert.match(r.divergencias[0].erro, /Types of property 'nota' are incompatible/)
  assert.match(r.divergencias[1].erro, /Types of property 'id' are incompatible/)
})

test('tsc: valor fora da união de literais e null onde o tipo não aceita falham', { skip: SEM_TSC }, (t) => {
  const r = compilar(t, [{ ...BASE, status: 'fechado' }, { ...BASE, id: null }])
  assert.deepEqual(r.outros, [])
  assert.deepEqual(r.divergencias.map((d) => d.nome), ['caso0', 'caso1'])
  assert.match(r.divergencias[0].erro, /Types of property 'status' are incompatible/)
  assert.match(r.divergencias[1].erro, /Types of property 'id' are incompatible/)
})

// --- Dicionários (objetos cujas chaves são dados, como `Stats.byStatus`) ----------------------------

test('gerarArquivo: campo de dicionário ganha a lista de chaves contra keyof, com a linha marcada', () => {
  const { texto, blocos } = gerarArquivo(
    [{ nome: 'stats', rota: 'GET /api/stats', tipo: 'Stats', resposta: { byStatus: { open: 1, resolved: 0 }, outro: 2, vazio: {} }, dicionarios: ['byStatus', 'outro', 'vazio', 'ausente'] }],
    () => './tipos',
  )
  const linhas = texto.split('\n')
  // `outro` (não é objeto) e `ausente` não geram lista: a atribuição do bloco já os confere.
  assert.deepEqual(blocos[0].chaves, [
    { linha: blocos[0].fim - 1, campo: 'byStatus' },
    { linha: blocos[0].fim, campo: 'vazio' },
  ])
  assert.equal(linhas[blocos[0].fim - 2], 'export const conferencia0_chaves0: (keyof NonNullable<Stats["byStatus"]>)[] = ["open" as const, "resolved" as const]')
  assert.equal(linhas[blocos[0].fim - 1], 'export const conferencia0_chaves1: (keyof NonNullable<Stats["vazio"]>)[] = []')
})

test('lerResultado: erro na linha de uma lista de chaves nomeia o campo', () => {
  const blocos = [{ nome: 'stats', rota: 'GET /api/stats', tipo: 'Stats', inicio: 3, fim: 9, chaves: [{ linha: 9, campo: 'byStatus' }] }]
  const saida = `/x/contrato.ts(9,14): error TS2322: Type '"closed"' is not assignable to type 'Status'.\n`
  const r = lerResultado(saida, '/x/contrato.ts', blocos)
  assert.equal(r.divergencias.length, 1)
  assert.match(r.divergencias[0].erro, /^chave desconhecida em 'byStatus': TS2322: Type '"closed"'/)
})

const TIPOS_DICIONARIO = `export type Status = 'open' | 'in_progress' | 'resolved'
export type Painel = {
  porStatus: Record<Status, number>
  porRotulo: Record<string, number>
}
`

const PAINEL = { porStatus: { open: 1, in_progress: 0, resolved: 2 }, porRotulo: { qualquer: 1 } }

function compilarPainel(t, respostas) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'contrato-front-teste-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  fs.writeFileSync(path.join(pasta, 'tipos.ts'), TIPOS_DICIONARIO)
  const conferencias = respostas.map((resposta, i) => ({
    nome: `caso${i}`,
    rota: `GET /caso${i}`,
    tipo: 'Painel',
    resposta,
    dicionarios: ['porStatus', 'porRotulo'],
  }))
  return conferir(conferencias, { pasta, web: WEB, importarDe: () => './tipos' })
}

test('tsc dicionário: chaves conhecidas passam; em Record<string, …> qualquer chave passa; campo a mais fora do dicionário passa', { skip: SEM_TSC }, (t) => {
  const r = compilarPainel(t, [PAINEL, { ...PAINEL, porRotulo: { outra: 3, mais: 4 }, extra: 'campo a mais' }])
  assert.deepEqual({ divergencias: r.divergencias, outros: r.outros }, { divergencias: [], outros: [] })
})

test('tsc dicionário: chave desconhecida, chave que falta e valor de outro tipo falham, citando o campo', { skip: SEM_TSC }, (t) => {
  const semResolved = { open: 1, in_progress: 0 }
  const r = compilarPainel(t, [
    { ...PAINEL, porStatus: { ...PAINEL.porStatus, closed: 4 } },
    { ...PAINEL, porStatus: semResolved },
    { ...PAINEL, porStatus: { ...PAINEL.porStatus, open: '1' } },
  ])
  assert.deepEqual(r.outros, [])
  assert.deepEqual(r.divergencias.map((d) => d.nome), ['caso0', 'caso1', 'caso2'])
  assert.match(r.divergencias[0].erro, /^chave desconhecida em 'porStatus': TS2322: .*"closed"/)
  assert.match(r.divergencias[1].erro, /Types of property 'porStatus' are incompatible/)
  assert.match(r.divergencias[1].erro, /Property 'resolved' is missing/)
  assert.match(r.divergencias[2].erro, /The types of 'porStatus\.open' are incompatible/)
})
