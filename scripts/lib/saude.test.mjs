import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { esperarSaude, responde200 } from './saude.mjs'

// Servidor que responde `status` a partir da requisição número `aPartirDe` (antes disso, 503).
async function servidor(t, { status = 200, aPartirDe = 1 } = {}) {
  let n = 0
  const s = http.createServer((req, res) => {
    n++
    res.statusCode = n >= aPartirDe ? status : 503
    res.end('x')
  })
  await new Promise((resolve) => s.listen({ host: '127.0.0.1', port: 0 }, resolve))
  t.after(() => s.close())
  return { url: `http://127.0.0.1:${s.address().port}/api/health`, requisicoes: () => n }
}

test('responde200: só 200 conta; conexão recusada dá false', async (t) => {
  const ok = await servidor(t)
  const erro = await servidor(t, { status: 500 })
  assert.equal(await responde200(ok.url), true)
  assert.equal(await responde200(erro.url), false)
  const fechado = http.createServer()
  await new Promise((resolve) => fechado.listen({ host: '127.0.0.1', port: 0 }, resolve))
  const porta = fechado.address().port
  await new Promise((resolve) => fechado.close(resolve))
  assert.equal(await responde200(`http://127.0.0.1:${porta}/`), false)
})

test('espera até o serviço responder 200, dentro do prazo', async (t) => {
  const s = await servidor(t, { aPartirDe: 4 })
  const r = await esperarSaude({ url: s.url, prazoMs: 5000, vivo: () => true, intervaloMs: 10 })
  assert.equal(r, 'ok')
  assert.equal(s.requisicoes(), 4)
})

test('prazo esgotado dá "prazo"', async (t) => {
  const s = await servidor(t, { status: 500 })
  const inicio = Date.now()
  const r = await esperarSaude({ url: s.url, prazoMs: 300, vivo: () => true, intervaloMs: 20 })
  assert.equal(r, 'prazo')
  assert.ok(Date.now() - inicio < 3000)
})

test('processo morto antes de responder dá "morreu" sem esperar o prazo', async (t) => {
  const s = await servidor(t, { status: 500 })
  const inicio = Date.now()
  const r = await esperarSaude({ url: s.url, prazoMs: 30_000, vivo: () => false, intervaloMs: 20 })
  assert.equal(r, 'morreu')
  assert.ok(Date.now() - inicio < 3000)
})

test('200 vindo de outro processo enquanto o nosso morre não vale (corrida de porta entre cópias)', async (t) => {
  const s = await servidor(t)
  let chamadas = 0
  // vivo na conferência antes da requisição, morto na conferência depois
  const r = await esperarSaude({ url: s.url, prazoMs: 5000, vivo: () => ++chamadas === 1, intervaloMs: 10 })
  assert.equal(r, 'morreu')
})
