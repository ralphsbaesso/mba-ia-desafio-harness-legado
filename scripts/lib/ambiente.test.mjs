import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { escreverAmbiente, formatarAmbiente, interpretarAmbiente, lerAmbiente, montarAmbiente } from './ambiente.mjs'

const CLI = fileURLToPath(new URL('./ambiente.mjs', import.meta.url))

function copiaTemporaria(t, nome) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-teste-env-')))
  t.after(() => fs.rmSync(base, { recursive: true, force: true }))
  const raiz = path.join(base, nome)
  fs.mkdirSync(raiz)
  execFileSync('git', ['init', '-q', raiz])
  return raiz
}

const cli = (raiz, ...args) => spawnSync(process.execPath, [CLI, '--dir', raiz, ...args], { encoding: 'utf8' })

test('ida e volta preserva valores com espaço, aspas, $, quebra de linha e vazio', () => {
  const vars = {
    A: 'com espaço',
    B: `aspa ' simples e " dupla`,
    C: '$HOME `x` \\ #;&!*',
    D: 'linha1\nlinha2\r\n',
    E: '',
    F: ' pontas ',
    G: 'tab\taqui',
  }
  assert.deepEqual(interpretarAmbiente(formatarAmbiente(vars)), vars)
})

test('arquivo gerado num caminho com espaço e caracteres especiais é relido igual', (t) => {
  const raiz = copiaTemporaria(t, `cópia b 'x' "y" $HOME \\ #;&`)
  const r = cli(raiz, 'gerar', '--porta-api', '4101', '--porta-web', '5201', '--porta-db', '55001')
  assert.equal(r.status, 0, r.stderr)
  const esperado = montarAmbiente({
    raiz,
    identidade: execFileSync(process.execPath, [fileURLToPath(new URL('./identidade.mjs', import.meta.url)), '--dir', raiz], { encoding: 'utf8' }).trim(),
    portaApi: 4101,
    portaWeb: 5201,
    portaDb: 55001,
  })
  assert.deepEqual(lerAmbiente(path.join(raiz, '.balcao', 'env')), esperado)
  assert.equal(esperado.UPLOAD_DIR, path.join(raiz, '.balcao', 'uploads'))
  assert.equal(cli(raiz, 'obter', 'UPLOAD_DIR').stdout, `${esperado.UPLOAD_DIR}\n`)
  const viaExecutar = cli(raiz, 'executar', '--', process.execPath, '-p', 'JSON.stringify(process.env)')
  const env = JSON.parse(viaExecutar.stdout)
  for (const [k, v] of Object.entries(esperado)) assert.equal(env[k], v, k)
})

test('obter: chave ausente e arquivo ainda não gerado dão 1; arquivo corrompido dá 2', (t) => {
  const raiz = copiaTemporaria(t, 'copia')
  const semAmbiente = cli(raiz, 'obter', 'PORT')
  assert.equal(semAmbiente.status, 1)
  assert.equal(semAmbiente.stdout, '')
  assert.match(semAmbiente.stderr, /esta cópia ainda não tem ambiente: rode \.\/scripts\/up\.sh/)
  escreverAmbiente(path.join(raiz, '.balcao', 'env'), { PORT: '4000' })
  assert.equal(cli(raiz, 'obter', 'PORT').status, 0)
  const semChave = cli(raiz, 'obter', 'WEB_PORT')
  assert.equal(semChave.status, 1)
  assert.equal(semChave.stderr, '')
  fs.writeFileSync(path.join(raiz, '.balcao', 'env'), 'PORT=4000 sem aspas\n')
  assert.equal(cli(raiz, 'obter', 'PORT').status, 2)
})

test('gerar exige as três portas', (t) => {
  const raiz = copiaTemporaria(t, 'copia')
  assert.equal(cli(raiz, 'gerar', '--porta-api', '4000', '--porta-web', '5173').status, 2)
})
