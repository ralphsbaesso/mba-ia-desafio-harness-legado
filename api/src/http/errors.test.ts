import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { errorHandler } from './errors'
import { DomainError, DomainErrorCode } from '../domain/errors'

// Um app Express de verdade, um só para o arquivo: a rota lança o erro do caso e o errorHandler
// responde com o objeto real do Express, sem falso que precise calar o tipo.
let erroDoCaso: Error = new Error('nenhum erro definido')
const app = express()
app.get('/', () => {
  throw erroDoCaso
})
app.use(errorHandler)
let servidor: http.Server
let port = 0

beforeAll(async () => {
  servidor = app.listen(0)
  await new Promise((ok) => servidor.once('listening', ok))
  port = (servidor.address() as AddressInfo).port
})
afterAll(() => new Promise((ok) => servidor.close(ok)))

function translate(err: Error & { type?: string }) {
  erroDoCaso = err
  return new Promise<{ status: number; body: unknown }>((ok, falha) => {
    http
      .get({ port, path: '/' }, (resposta) => {
        let texto = ''
        resposta.setEncoding('utf8')
        resposta.on('data', (parte: string) => (texto += parte))
        resposta.on('end', () => ok({ status: resposta.statusCode ?? 0, body: JSON.parse(texto) }))
      })
      .on('error', falha)
  })
}

const cases: [DomainErrorCode, number][] = [
  ['validation_error', 422],
  ['forbidden', 403],
  ['not_found', 404],
  ['invalid_transition', 409],
  ['file_too_large', 413],
  ['unsupported_type', 415],
  ['email_taken', 409],
  ['invalid_credentials', 401],
  ['unauthorized', 401],
  ['db_unavailable', 503],
]

describe('errorHandler', () => {
  it.each(cases)('traduz o erro de domínio %s para %i com o corpo {error, message}', async (code, status) => {
    expect(await translate(new DomainError(code, 'mensagem'))).toEqual({ status, body: { error: code, message: 'mensagem' } })
  })

  it('erro do multer sai como 422 com a mensagem dele', async () => {
    const err = Object.assign(new Error('Unexpected file field'), { name: 'MulterError' })
    expect(await translate(err)).toEqual({ status: 422, body: { error: 'validation_error', message: 'Unexpected file field' } })
  })

  it('JSON inválido sai como 400', async () => {
    const err = Object.assign(new Error('Unexpected end of JSON input'), { type: 'entity.parse.failed' })
    expect(await translate(err)).toEqual({ status: 400, body: { error: 'bad_request', message: 'JSON inválido' } })
  })

  it('erro inesperado sai como 500 e vai para o log', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = new Error('boom')
    expect(await translate(err)).toEqual({ status: 500, body: { error: 'internal_error', message: 'Erro interno' } })
    expect(log).toHaveBeenCalledWith('erro inesperado', err)
    log.mockRestore()
  })
})
