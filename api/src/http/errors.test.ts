import { describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'
import { errorHandler } from './errors'
import { DomainError, DomainErrorCode } from '../domain/errors'

function translate(err: Error & { type?: string }) {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(body: unknown) {
      this.body = body
      return this
    },
  }
  errorHandler(err, {} as Request, res as unknown as Response, () => {})
  return { status: res.statusCode, body: res.body }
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
  it.each(cases)('traduz o erro de domínio %s para %i com o corpo {error, message}', (code, status) => {
    expect(translate(new DomainError(code, 'mensagem'))).toEqual({ status, body: { error: code, message: 'mensagem' } })
  })

  it('erro do multer sai como 422 com a mensagem dele', () => {
    const err = Object.assign(new Error('Unexpected file field'), { name: 'MulterError' })
    expect(translate(err)).toEqual({ status: 422, body: { error: 'validation_error', message: 'Unexpected file field' } })
  })

  it('JSON inválido sai como 400', () => {
    const err = Object.assign(new Error('Unexpected end of JSON input'), { type: 'entity.parse.failed' })
    expect(translate(err)).toEqual({ status: 400, body: { error: 'bad_request', message: 'JSON inválido' } })
  })

  it('erro inesperado sai como 500 e vai para o log', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = new Error('boom')
    expect(translate(err)).toEqual({ status: 500, body: { error: 'internal_error', message: 'Erro interno' } })
    expect(log).toHaveBeenCalledWith('erro inesperado', err)
    log.mockRestore()
  })
})
