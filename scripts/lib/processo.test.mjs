import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import {
  ErroRegistro,
  estaVivo,
  estadosDoGrupo,
  estadosNaSaidaDoPs,
  grupoVivo,
  horarioDeInicio,
  iniciar,
  lerRegistro,
  parar,
  pararTodos,
} from './processo.mjs'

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

// Roda num node à parte: o executor do node:test trata os sinais no próprio processo (cancela os
// testes), e um lançador sem tratador morreria. Pontos de injeção, sem nada que dependa de tempo:
// - janela:   gravarRegistro envia o sinal e espera o evento disparar; só então grava.
// - sincrono: gravarRegistro grava e envia o sinal sem esperar a entrega (cobre as voltas do laço
//             de eventos antes de remover o tratador).
// - limpeza:  como janela, e o kill de SIGTERM do parar de limpeza envia um segundo sinal.
// - antes:    há registro anterior; a leitura do horário dele envia o sinal (antes do spawn).
const LANCADOR_COM_SINAL = `
import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import { iniciar, gravarRegistroPadrao, lerRegistro, sistemaPadrao } from ${JSON.stringify(new URL('./processo.mjs', import.meta.url).href)}
const [estado, sinal, modo] = process.argv.slice(1)
const segundo = sinal === 'SIGTERM' ? 'SIGINT' : 'SIGTERM'
const PID_ANTERIOR = 2 ** 22 + 12345
const relato = { ouvintesAntes: process.listenerCount(sinal), gravou: false }
// Só mantém o laço de eventos vivo enquanto o sinal é entregue (o lançador desreferencia o filho).
const manterVivo = setInterval(() => {}, 2 ** 30)
const gravarRegistro = async (e, nome, registro) => {
  fs.writeFileSync(path.join(e, 'pid'), String(registro.pid))
  if (modo === 'sincrono') {
    gravarRegistroPadrao(e, nome, registro)
    relato.gravou = true
    process.kill(process.pid, sinal)
    return
  }
  const entregue = once(process, sinal)
  process.kill(process.pid, sinal)
  await entregue
  gravarRegistroPadrao(e, nome, registro)
  relato.gravou = lerRegistro(e, nome) !== null
}
let segundoEnviado = false
const sistema = {
  ...sistemaPadrao,
  horario: (pid) => {
    if (modo === 'antes' && pid === PID_ANTERIOR) {
      process.kill(process.pid, sinal)
      return null
    }
    return sistemaPadrao.horario(pid)
  },
  kill: (alvo, s) => {
    if (modo === 'limpeza' && s === 'SIGTERM' && !segundoEnviado) {
      segundoEnviado = true
      process.kill(process.pid, segundo)
    }
    return sistemaPadrao.kill(alvo, s)
  },
}
if (modo === 'antes') {
  fs.mkdirSync(path.join(estado, 'processos'), { recursive: true })
  fs.writeFileSync(path.join(estado, 'processos', 'api.json'), JSON.stringify({ nome: 'api', pid: PID_ANTERIOR, inicio: 'Mon Jan  1 00:00:00 2001' }))
}
try {
  await iniciar({ estado, nome: 'api', comando: 'sh', args: ['-c', 'sleep 300 & wait'], aguardarMs: 1000, gravarRegistro, sistema })
  relato.erro = null
} catch (err) {
  relato.erro = err.constructor.name
  relato.sinal = err.sinal
}
clearInterval(manterVivo)
relato.segundoEnviado = segundoEnviado
relato.ouvintesDepois = process.listenerCount(sinal)
relato.log = fs.existsSync(path.join(estado, 'logs', 'api.log'))
console.log(JSON.stringify(relato))
`

function lancarComSinal(t, sinal, modo) {
  const estado = estadoTemporario(t)
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', LANCADOR_COM_SINAL, estado, sinal, modo], { encoding: 'utf8' })
  let pid = null
  try {
    pid = Number(fs.readFileSync(path.join(estado, 'pid'), 'utf8'))
  } catch {}
  // Rede de segurança: o grupo lançado não sobrevive ao teste, mesmo se o lançador morreu.
  if (pid > 1) t.after(() => grupoVivo(pid) && process.kill(-pid, 'SIGKILL'))
  assert.equal(r.status, 0, `lançador terminou por ${r.signal ?? `código ${r.status}`}: ${r.stderr}`)
  return { estado, pid, relato: JSON.parse(r.stdout) }
}

for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT']) {
  for (const modo of ['janela', 'sincrono', 'limpeza']) {
    test(`${sinal} entre o spawn e a gravação do registro (${modo}): grupo encerrado, registro removido`, (t) => {
      const { estado, pid, relato } = lancarComSinal(t, sinal, modo)
      assert.ok(pid > 1)
      assert.deepEqual(relato, {
        ouvintesAntes: 0,
        gravou: true,
        erro: 'InterrompidoPorSinal',
        sinal, // na limpeza, o segundo sinal é ignorado: vale o primeiro
        segundoEnviado: modo === 'limpeza',
        ouvintesDepois: 0,
        log: true,
      })
      assert.equal(grupoVivo(pid), false)
      assert.equal(lerRegistro(estado, 'api'), null)
    })
  }

  test(`${sinal} antes do spawn: nada é lançado`, (t) => {
    const { estado, pid, relato } = lancarComSinal(t, sinal, 'antes')
    assert.equal(pid, null)
    assert.deepEqual(relato, { ouvintesAntes: 0, gravou: false, erro: 'InterrompidoPorSinal', sinal, segundoEnviado: false, ouvintesDepois: 0, log: false })
    assert.ok(lerRegistro(estado, 'api')) // o registro anterior não é tocado por iniciar
  })
}

test('sem sinal, iniciar não deixa tratador de sinal instalado', async (t) => {
  const estado = estadoTemporario(t)
  const sinais = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT']
  const antes = sinais.map((s) => process.listenerCount(s))
  const reg = await iniciar({ estado, nome: 'api', comando: 'sleep', args: ['300'] })
  assert.deepEqual(sinais.map((s) => process.listenerCount(s)), antes)
  assert.equal((await parar(estado, 'api')).resultado, 'encerrado')
  assert.equal(grupoVivo(reg.pid), false)
})

test('estadosNaSaidaDoPs: só os membros do grupo pedido', () => {
  const saida = '    1 Ss\n    0 S\n 4242 S+\n 4242 Z\n42420 R\n 4242 Zs\n\n'
  assert.deepEqual(estadosNaSaidaDoPs(saida, 4242), ['S+', 'Z', 'Zs'])
  assert.deepEqual(estadosNaSaidaDoPs(saida, 999), [])
  const meuGrupo = Number(execFileSync('ps', ['-o', 'pgid=', '-p', String(process.pid)], { encoding: 'utf8' }))
  assert.ok(estadosDoGrupo(meuGrupo).some((e) => !e.startsWith('Z')))
})

const INICIO = 'Mon Jan  1 00:00:00 2001'
// Sistema falso: líder com o horário do registro e o estado dado; grupo com os estados dados.
function sistemaFalso({ lider = 'S', grupo = ['S'], kills = [] } = {}) {
  return {
    horario: () => INICIO,
    estado: () => lider,
    estados: typeof grupo === 'function' ? grupo : () => grupo,
    kill: (...a) => kills.push(a),
  }
}

test('grupo só com zumbis conta como encerrado; com membro vivo, não', async (t) => {
  const estado = estadoTemporario(t)
  const kills = []
  escreverRegistro(estado, 'z', { nome: 'z', pid: 4242, inicio: INICIO })
  assert.equal((await parar(estado, 'z', { sistema: sistemaFalso({ grupo: ['Z', 'Zs'], kills }) })).resultado, 'encerrado')
  assert.equal(lerRegistro(estado, 'z'), null)
  assert.deepEqual(kills, [[-4242, 'SIGTERM'], [-4242, 0]])

  escreverRegistro(estado, 'z', { nome: 'z', pid: 4242, inicio: INICIO })
  await assert.rejects(parar(estado, 'z', { prazoMs: 1, sistema: sistemaFalso({ grupo: ['Z', 'S'] }) }), /continua vivo mesmo após SIGKILL/)
  assert.ok(lerRegistro(estado, 'z'))
})

test('líder zumbi: estaVivo dá false; iniciar não recusa com "já está no ar"; parar dá ja-parado', async (t) => {
  const estado = estadoTemporario(t)
  const registro = { nome: 'z', pid: 2 ** 22 + 12345, inicio: INICIO }
  assert.equal(estaVivo(registro, sistemaFalso({ lider: 'Z' })), false)
  assert.equal(estaVivo(registro, sistemaFalso({ lider: 'Zs' })), false)
  assert.equal(estaVivo(registro, sistemaFalso({ lider: 'S' })), true)
  assert.equal(estaVivo(registro, sistemaFalso({ lider: null })), false)

  // Líder zumbi com outro membro vivo: o grupo ainda está no ar.
  escreverRegistro(estado, 'z', registro)
  await assert.rejects(iniciar({ estado, nome: 'z', comando: 'true', sistema: sistemaFalso({ lider: 'Z', grupo: ['Z', 'S'] }) }), /já está no ar/)

  // Só o líder zumbi: iniciar passa da conferência (o lançamento real é de `sleep`, parado em seguida).
  const reg = await iniciar({ estado, nome: 'z', comando: 'sleep', args: ['300'], sistema: { ...sistemaFalso({ lider: 'Z', grupo: ['Z'] }), horario: (pid) => (pid === registro.pid ? INICIO : horarioDeInicio(pid)) } })
  assert.notEqual(reg.pid, registro.pid)
  assert.equal((await parar(estado, 'z')).resultado, 'encerrado')

  escreverRegistro(estado, 'z', registro)
  const kills = []
  assert.equal((await parar(estado, 'z', { sistema: sistemaFalso({ lider: 'Z', grupo: ['Z'], kills }) })).resultado, 'ja-parado')
  assert.deepEqual(kills, [[-registro.pid, 0]])
})

test('falha do ps ao ler os estados do grupo ou do líder é erro, não "encerrado"', async (t) => {
  const estado = estadoTemporario(t)
  const falha = () => {
    throw new Error('ps falhou')
  }
  escreverRegistro(estado, 'z', { nome: 'z', pid: 4242, inicio: INICIO })
  await assert.rejects(parar(estado, 'z', { sistema: { ...sistemaFalso(), estados: falha } }), /ps falhou/)
  assert.ok(lerRegistro(estado, 'z'))
  await assert.rejects(parar(estado, 'z', { sistema: { ...sistemaFalso(), estado: falha } }), /ps falhou/)
  assert.ok(lerRegistro(estado, 'z'))
  assert.throws(() => estaVivo(lerRegistro(estado, 'z'), { ...sistemaFalso(), estado: falha }), /ps falhou/)
})

test('zumbi real que ninguém recolhe: estaVivo dá false e parar não falha por causa dele', async (t) => {
  // bash com `set -m` põe o job em grupo próprio; o `exec sleep` vira pai do job e nunca o recolhe.
  const bash = spawnSync('bash', ['-c', 'true'])
  if (bash.status !== 0) {
    const motivo = `bash indisponível (${bash.error?.message ?? `saída ${bash.status}`}); zumbi real não testado`
    t.diagnostic(motivo)
    return t.skip(motivo)
  }
  const pai = spawn('bash', ['-c', 'set -m; true & exec sleep 300'], { stdio: 'ignore' })
  t.after(() => pai.kill('SIGKILL'))
  let zumbi
  let visto = ''
  try {
    await ate(() => {
      const linhas = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,pgid=,stat='], { encoding: 'utf8' }).trim().split('\n')
      const filho = linhas.map((l) => l.trim().split(/\s+/)).find(([, ppid]) => Number(ppid) === pai.pid)
      visto = filho ? `filho do pai ${pai.pid}: pid ${filho[0]}, pgid ${filho[2]}, stat ${filho[3]}` : `pai ${pai.pid} sem filho`
      if (filho && filho[0] === filho[2] && filho[3].startsWith('Z')) zumbi = Number(filho[0])
      return zumbi !== undefined
    })
  } catch {
    const motivo = `o sistema não deixou montar um zumbi em grupo próprio em 5 s (último visto: ${visto}); zumbi real não testado`
    t.diagnostic(motivo)
    return t.skip(motivo)
  }
  assert.doesNotThrow(() => process.kill(-zumbi, 0)) // kill(-pgid, 0) ainda o enxerga
  const estado = estadoTemporario(t)
  escreverRegistro(estado, 'z', { nome: 'z', pid: zumbi, inicio: horarioDeInicio(zumbi) })
  assert.equal(estaVivo(lerRegistro(estado, 'z')), false)
  assert.equal(grupoVivo(zumbi), false)
  assert.equal((await parar(estado, 'z', { prazoMs: 1000 })).resultado, 'ja-parado')
  assert.equal(lerRegistro(estado, 'z'), null)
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
