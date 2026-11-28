import { describe, expect, it } from 'vitest'
import type { Request, Response } from 'express'
import { errorHandler, HttpError } from './errors'
import { DomainError, DomainErrorCode } from '../domain/errors'

function translate(err: unknown) {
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
]

describe('errorHandler', () => {
  it.each(cases)('traduz o erro de domínio %s para %i com o corpo {error, message}', (code, status) => {
    expect(translate(new DomainError(code, 'mensagem'))).toEqual({ status, body: { error: code, message: 'mensagem' } })
  })

  it('mantém a tradução do HttpError', () => {
    expect(translate(new HttpError(401, 'unauthorized', 'Usuário não encontrado'))).toEqual({
      status: 401,
      body: { error: 'unauthorized', message: 'Usuário não encontrado' },
    })
  })
})
