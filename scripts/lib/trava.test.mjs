import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import { adquirirTrava, liberarTrava, TravaOcupada } from './trava.mjs'

function estadoTemporario(t) {
  const estado = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-teste-trava-'))
  t.after(() => fs.rmSync(estado, { recursive: true, force: true }))
  return estado
}

function sleepVivo(t) {
  const filho = spawn('sleep', ['60'], { stdio: 'ignore' })
  t.after(() => filho.kill('SIGKILL'))
  return filho
}

const lerDono = (estado) => JSON.parse(fs.readFileSync(path.join(estado, 'lock', 'dono'), 'utf8'))

test('segunda aquisição falha com mensagem clara enquanto o dono vive', (t) => {
  const estado = estadoTemporario(t)
  adquirirTrava(estado, { pid: process.pid, rotulo: 'up' })
  const outro = sleepVivo(t)
  assert.throws(
    () => adquirirTrava(estado, { pid: outro.pid }),
    (err) => err instanceof TravaOcupada && /outra execução já está em andamento.*PID \d+ \(up\)/.test(err.message),
  )
  assert.equal(lerDono(estado).pid, process.pid)
})

test('trava de dono morto é substituída', async (t) => {
  const estado = estadoTemporario(t)
  const efemero = sleepVivo(t)
  adquirirTrava(estado, { pid: efemero.pid })
  efemero.kill('SIGKILL')
  await once(efemero, 'exit')
  adquirirTrava(estado, { pid: process.pid })
  assert.equal(lerDono(estado).pid, process.pid)
})

test('dono com mesmo PID e horário diferente (PID reutilizado) é tratado como morto', (t) => {
  const estado = estadoTemporario(t)
  adquirirTrava(estado, { pid: process.pid })
  const arquivo = path.join(estado, 'lock', 'dono')
  fs.writeFileSync(arquivo, JSON.stringify({ ...lerDono(estado), inicio: 'Mon Jan  1 00:00:00 2001' }))
  const outro = sleepVivo(t)
  adquirirTrava(estado, { pid: outro.pid })
  assert.equal(lerDono(estado).pid, outro.pid)
})

test('falha do ps conta como trava ocupada, nunca como abandonada', (t) => {
  const estado = estadoTemporario(t)
  adquirirTrava(estado, { pid: process.pid })
  const horario = (pid) => {
    if (pid === 4242) return 'Mon Jan  1 00:00:00 2001'
    throw new Error('ps indisponível')
  }
  assert.throws(() => adquirirTrava(estado, { pid: 4242, horario }), TravaOcupada)
  assert.equal(lerDono(estado).pid, process.pid)
})

test('liberar por quem não é dono não remove; pelo dono remove; sem trava é idempotente', (t) => {
  const estado = estadoTemporario(t)
  adquirirTrava(estado, { pid: process.pid })
  assert.throws(() => liberarTrava(estado, { pid: process.pid + 1 }), TravaOcupada)
  assert.ok(fs.existsSync(path.join(estado, 'lock')))
  assert.equal(liberarTrava(estado, { pid: process.pid }), true)
  assert.equal(liberarTrava(estado, { pid: process.pid }), false)
})

test('pasta de trava sem dono recente não é removida (nem por liberar, nem por adquirir)', (t) => {
  const estado = estadoTemporario(t)
  fs.mkdirSync(path.join(estado, 'lock'))
  assert.throws(() => liberarTrava(estado, { pid: process.pid }), TravaOcupada)
  assert.throws(() => adquirirTrava(estado, { pid: process.pid }), TravaOcupada)
  assert.ok(fs.existsSync(path.join(estado, 'lock')))
  const velho = new Date(Date.now() - 120_000)
  fs.utimesSync(path.join(estado, 'lock'), velho, velho)
  adquirirTrava(estado, { pid: process.pid })
  assert.equal(lerDono(estado).pid, process.pid)
})
