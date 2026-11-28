import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { ErroRegistro, estaVivo, horarioDeInicio, iniciar, lerRegistro, parar, pararTodos } from './processo.mjs'

const CLI = fileURLToPath(new URL('./processo.mjs', import.meta.url))

function estadoTemporario(t) {
  const estado = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-teste-proc-'))
  t.after(() => {
    // Rede de segurança: nenhum grupo lançado pelo teste sobrevive a ele.
    for (const nome of fs.existsSync(path.join(estado, 'processos')) ? fs.readdirSync(path.join(estado, 'processos')) : []) {
      try {
        const { pid } = JSON.parse(fs.readFileSync(path.join(estado, 'processos', nome), 'utf8'))
        if (Number.isInteger(pid) && pid > 1) process.kill(-pid, 'SIGKILL')
      } catch {}
    }
    fs.rmSync(estado, { recursive: true, force: true })
  })
  return estado
}

function grupoVivo(pgid) {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (err) {
    return err.code !== 'ESRCH'
  }
}

async function ate(condicao, prazoMs = 5000) {
  const limite = Date.now() + prazoMs
  while (!condicao()) {
    if (Date.now() > limite) throw new Error('condição não atingida no prazo')
    await esperar(50)
  }
}

function escreverRegistro(estado, nome, registro) {
  fs.mkdirSync(path.join(estado, 'processos'), { recursive: true })
  fs.writeFileSync(path.join(estado, 'processos', `${nome}.json`), typeof registro === 'string' ? registro : JSON.stringify(registro))
}

// lstart com deslocamento em segundos, no mesmo formato do ps (LC_ALL=C, TZ=UTC).
function deslocarHorario(lstart, segundos) {
  const d = new Date(Date.parse(`${lstart} UTC`) + segundos * 1000)
  const [dia, , mes] = d.toUTCString().split(' ') // "Fri, 27 Nov 2026 22:15:10 GMT"
  return `${dia.slice(0, 3)} ${mes} ${d.getUTCDate()} ${d.toISOString().slice(11, 19)} ${d.getUTCFullYear()}`
}

function comTZ(t, tz) {
  const antes = process.env.TZ
  process.env.TZ = tz
  t.after(() => {
    if (antes === undefined) delete process.env.TZ
    else process.env.TZ = antes
  })
}

const COM_FILHO = ['sh', ['-c', 'sleep 300 & wait']]

test('registro com pid 0, 1, -1 ou "1" nunca chega a um kill', async (t) => {
  const estado = estadoTemporario(t)
  const chamadas = []
  const sistema = {
    horario: (pid) => (chamadas.push(['horario', pid]), 'Mon Jan  1 00:00:00 2001'),
    kill: (alvo, sinal) => chamadas.push(['kill', alvo, sinal]),
  }
  for (const [i, pid] of [0, 1, -1, '1', 2.5].entries()) {
    escreverRegistro(estado, `r${i}`, { nome: `r${i}`, pid, inicio: 'Mon Jan  1 00:00:00 2001' })
    await assert.rejects(parar(estado, `r${i}`, { sistema }), ErroRegistro)
  }
  escreverRegistro(estado, 'corrompido', '{ não é json')
  await assert.rejects(parar(estado, 'corrompido', { sistema }), ErroRegistro)
  assert.deepEqual(chamadas, [])
})

test('registro sem horário de início, ou com ps falhando, não vira "alheio" e é mantido', async (t) => {
  const estado = estadoTemporario(t)
  const kills = []
  escreverRegistro(estado, 'sem-inicio', { nome: 'sem-inicio', pid: 4242 })
  await assert.rejects(parar(estado, 'sem-inicio', { sistema: { horario: () => 'x', kill: (...a) => kills.push(a) } }), ErroRegistro)
  escreverRegistro(estado, 'ps-falha', { nome: 'ps-falha', pid: 4242, inicio: 'Mon Jan  1 00:00:00 2001' })
  const sistema = {
    horario: () => {
      throw new Error('ps indisponível')
    },
    kill: (...a) => kills.push(a),
  }
  await assert.rejects(parar(estado, 'ps-falha', { sistema }), /ps indisponível/)
  assert.deepEqual(kills, [])
  assert.ok(lerRegistro(estado, 'ps-falha'))
})

test('horarioDeInicio: PID inexistente dá null; o próprio processo dá um horário legível', () => {
  assert.equal(horarioDeInicio(2 ** 22 + 12345), null)
  assert.ok(!Number.isNaN(Date.parse(horarioDeInicio(process.pid))))
})

test('o mesmo PID lido com TZ diferentes no chamador dá o mesmo horário', (t) => {
  comTZ(t, 'Asia/Tokyo')
  const emToquio = horarioDeInicio(process.pid)
  process.env.TZ = 'America/Sao_Paulo'
  assert.equal(horarioDeInicio(process.pid), emToquio)
})

test('processo iniciado com um TZ e parado com outro é encerrado, não "alheio"', async (t) => {
  const estado = estadoTemporario(t)
  comTZ(t, 'Asia/Tokyo')
  const reg = await iniciar({ estado, nome: 'api', comando: 'sleep', args: ['300'] })
  process.env.TZ = 'America/Sao_Paulo'
  assert.equal((await parar(estado, 'api')).resultado, 'encerrado')
  assert.equal(grupoVivo(reg.pid), false)
})

test('falha ao gravar o registro: iniciar falha e o processo não sobrevive', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root ignora permissão de pasta')
  const estado = estadoTemporario(t)
  const pasta = path.join(estado, 'processos')
  fs.mkdirSync(pasta)
  fs.chmodSync(pasta, 0o500)
  let pid
  try {
    await assert.rejects(iniciar({ estado, nome: 'api', comando: COM_FILHO[0], args: COM_FILHO[1] }), (err) => {
      pid = Number(/PID (\d+), encerrado/.exec(err.message)?.[1])
      return /não foi possível gravar o registro/.test(err.message)
    })
  } finally {
    // Os ganchos t.after rodam na ordem de registro: a pasta já teria sido apagada.
    fs.chmodSync(pasta, 0o700)
  }
  assert.ok(pid > 1)
  await ate(() => !grupoVivo(pid))
  assert.deepEqual(fs.readdirSync(pasta), [])
})

test('iniciar e parar um processo com filho encerra o grupo inteiro', async (t) => {
  const estado = estadoTemporario(t)
  const reg = await iniciar({ estado, nome: 'worker', comando: COM_FILHO[0], args: COM_FILHO[1] })
  assert.equal(lerRegistro(estado, 'worker').pid, reg.pid)
  assert.ok(fs.readFileSync(reg.log, 'utf8').includes('iniciando: sh -c'))
  await ate(() => execFileSync('ps', ['-o', 'pid=', '-g', String(reg.pid)], { encoding: 'utf8' }).trim().split('\n').length === 2)
  assert.equal(estaVivo(reg), true)
  await assert.rejects(iniciar({ estado, nome: 'worker', comando: 'sleep', args: ['1'] }), /já está no ar/)
  assert.equal((await parar(estado, 'worker')).resultado, 'encerrado')
  assert.equal(grupoVivo(reg.pid), false)
  assert.equal(lerRegistro(estado, 'worker'), null)
})

test('horário com 1 s de diferença ainda é o mesmo processo', async (t) => {
  const estado = estadoTemporario(t)
  const reg = await iniciar({ estado, nome: 'api', comando: 'sleep', args: ['300'] })
  escreverRegistro(estado, 'api', { ...reg, inicio: deslocarHorario(reg.inicio, 1) })
  assert.equal(estaVivo(lerRegistro(estado, 'api')), true)
  assert.equal((await parar(estado, 'api')).resultado, 'encerrado')
  assert.equal(grupoVivo(reg.pid), false)
})

test('líder morto com SIGKILL: parar ainda encerra o filho', async (t) => {
  const estado = estadoTemporario(t)
  const reg = await iniciar({ estado, nome: 'api', comando: COM_FILHO[0], args: COM_FILHO[1] })
  await ate(() => execFileSync('ps', ['-o', 'pid=', '-g', String(reg.pid)], { encoding: 'utf8' }).trim().split('\n').length === 2)
  process.kill(reg.pid, 'SIGKILL')
  await ate(() => horarioDeInicio(reg.pid) === null)
  assert.equal(grupoVivo(reg.pid), true)
  assert.equal(estaVivo(reg), false)
  assert.equal((await parar(estado, 'api')).resultado, 'encerrado')
  assert.equal(grupoVivo(reg.pid), false)
})

test('registro apontando para um PID alheio (outro horário): o processo sobrevive', async (t) => {
  const estado = estadoTemporario(t)
  const alheio = spawn('sleep', ['300'], { stdio: 'ignore' })
  t.after(() => alheio.kill('SIGKILL'))
  escreverRegistro(estado, 'web', { nome: 'web', pid: alheio.pid, inicio: 'Mon Jan  1 00:00:00 2001' })
  assert.equal((await parar(estado, 'web')).resultado, 'alheio')
  assert.notEqual(horarioDeInicio(alheio.pid), null)
  assert.equal(lerRegistro(estado, 'web'), null)
})

test('pararTodos com um registro corrompido ainda para o outro e reporta o ruim', async (t) => {
  const estado = estadoTemporario(t)
  const bom = await iniciar({ estado, nome: 'bom', comando: 'sleep', args: ['300'] })
  escreverRegistro(estado, 'ruim', '{"pid": 0}')
  const resultados = await pararTodos(estado)
  assert.equal(resultados.find((r) => r.nome === 'bom').resultado, 'encerrado')
  assert.match(resultados.find((r) => r.nome === 'ruim').erro, /pid 0/)
  assert.equal(grupoVivo(bom.pid), false)
  assert.ok(fs.existsSync(path.join(estado, 'processos', 'ruim.json')))
})

test('CLI: --aguardar devolve 3 e mostra só o log desta execução; log <nome> idem', (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-teste-cli-')))
  t.after(() => fs.rmSync(base, { recursive: true, force: true }))
  execFileSync('git', ['init', '-q', base])
  const cli = (...args) => spawnSync(process.execPath, [CLI, '--dir', base, ...args], { encoding: 'utf8' })

  const r1 = cli('iniciar', '--nome', 'api', '--aguardar', '2', '--', 'sh', '-c', 'sleep 0.3; echo primeira EADDRINUSE; exit 1')
  assert.equal(r1.status, 3, r1.stderr)
  assert.match(r1.stderr, /primeira EADDRINUSE/)
  const r2 = cli('iniciar', '--nome', 'api', '--aguardar', '2', '--', 'sh', '-c', 'echo segunda; exit 1')
  assert.equal(r2.status, 3, r2.stderr)
  assert.match(r2.stderr, /segunda/)
  assert.doesNotMatch(r2.stderr, /primeira/)
  assert.ok(!fs.existsSync(path.join(base, '.balcao', 'processos', 'api.json')))
  assert.doesNotMatch(cli('log', 'api').stdout, /primeira/)

  const r3 = cli('iniciar', '--nome', 'web', '--aguardar', '1', '--', 'sh', '-c', 'echo no ar; sleep 300')
  assert.equal(r3.status, 0, r3.stderr)
  const pid = Number(r3.stdout.trim())
  t.after(() => grupoVivo(pid) && process.kill(-pid, 'SIGKILL'))
  assert.equal(cli('vivo', 'web').status, 0)
  assert.match(cli('log', 'web').stdout, /no ar/)
  const parado = cli('parar', 'web')
  assert.equal(parado.status, 0, parado.stderr)
  assert.equal(cli('vivo', 'web').status, 1)
  assert.match(cli('log', 'web', '--linhas', '1').stdout, /^no ar\n$/)
})
