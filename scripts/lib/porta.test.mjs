import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { portaLivre, proximaPortaLivre } from './porta.mjs'

async function escutar(t, host, port = 0) {
  const servidor = net.createServer()
  await new Promise((resolve, reject) => {
    servidor.once('error', reject)
    servidor.listen({ host, port }, resolve)
  })
  t.after(() => servidor.close())
  return servidor.address().port
}

test('porta com alguém em 127.0.0.1 está ocupada', async (t) => {
  const porta = await escutar(t, '127.0.0.1')
  assert.equal(await portaLivre(porta), false)
})

test('porta com alguém só em ::1 está ocupada (se a máquina tiver IPv6)', async (t) => {
  let porta
  try {
    porta = await escutar(t, '::1')
  } catch {
    t.skip('sem IPv6 nesta máquina')
    return
  }
  assert.equal(await portaLivre(porta), false)
})

test('proxima pula as portas ocupadas e as de evitar', async (t) => {
  const ocupada = await escutar(t, '0.0.0.0')
  const achada = await proximaPortaLivre(ocupada, { evitar: [ocupada + 1] })
  assert.ok(achada >= ocupada + 2, `achou ${achada} a partir de ${ocupada}`)
  assert.equal(await portaLivre(achada), true)
})
