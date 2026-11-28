import { NextFunction, Request, Response } from 'express'
import { DomainError, DomainErrorCode } from '../domain/errors'

// Record sobre a união: um código novo em DomainErrorCode sem status aqui não compila.
const DOMAIN_ERROR_STATUS: Record<DomainErrorCode, number> = {
  validation_error: 422,
  forbidden: 403,
  not_found: 404,
  invalid_transition: 409,
  file_too_large: 413,
  unsupported_type: 415,
  email_taken: 409,
  invalid_credentials: 401,
  unauthorized: 401,
  db_unavailable: 503,
}

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next)
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Rota não encontrada' })
}

// O Express entrega aqui o que foi lançado ou passado a next(err): erro de domínio, do multer, do body-parser
// (`type: 'entity.parse.failed'`) ou inesperado.
export function errorHandler(err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof DomainError) {
    return res.status(DOMAIN_ERROR_STATUS[err.code]).json({ error: err.code, message: err.message })
  }
  if (err.name === 'MulterError') {
    return res.status(422).json({ error: 'validation_error', message: err.message })
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'bad_request', message: 'JSON inválido' })
  }
  console.log('erro inesperado', err)
  res.status(500).json({ error: 'internal_error', message: 'Erro interno' })
}
