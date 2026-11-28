import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { hashCurto, identidadeDe, normalizarNome, resolverRaiz } from './identidade.mjs'

test('fórmula da identidade congelada (vetor fixo)', () => {
  // Conferido fora do Node: printf %s /home/fulano/copia | sha256sum | cut -c1-10
  assert.equal(hashCurto('/home/fulano/copia'), '739613cbf8')
  assert.equal(identidadeDe('/home/fulano/copia'), 'balcao-copia-739613cbf8')
  assert.equal(normalizarNome('Cópia B (2)'), 'copia-b-2')
})

test('mesmo nome em lugares diferentes não colide', () => {
  assert.notEqual(identidadeDe('/a/copia'), identidadeDe('/b/copia'))
})

test('nome que normaliza para vazio cai em balcao-<hash>', () => {
  assert.equal(normalizarNome('日本語'), '')
  assert.equal(identidadeDe('/tmp/日本語'), `balcao-${hashCurto('/tmp/日本語')}`)
})

test('ignora GIT_DIR/GIT_WORK_TREE herdados (ex.: dentro de um hook)', (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-teste-id-')))
  t.after(() => fs.rmSync(base, { recursive: true, force: true }))
  const a = path.join(base, 'a')
  const b = path.join(base, 'b')
  for (const d of [a, b]) {
    fs.mkdirSync(d)
    execFileSync('git', ['init', '-q', d])
  }
  const antes = { GIT_DIR: process.env.GIT_DIR, GIT_WORK_TREE: process.env.GIT_WORK_TREE }
  process.env.GIT_DIR = path.join(b, '.git')
  process.env.GIT_WORK_TREE = b
  t.after(() => {
    for (const [k, v] of Object.entries(antes)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })
  assert.equal(resolverRaiz(a), a)
})
