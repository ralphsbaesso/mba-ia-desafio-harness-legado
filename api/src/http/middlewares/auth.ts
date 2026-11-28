import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { CurrentUser, ROLES } from '../../domain/ticket'

// Conferência de que o usuário do token ainda existe; vem de um serviço, pela composição.
export type UserExists = (id: string) => Promise<boolean>

function invalidToken(res: Response) {
  res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
}

// Só aceita as claims que signToken grava: `sub` string não vazia e `role` um dos papéis do domínio.
function readClaims(payload: string | jwt.JwtPayload): CurrentUser | null {
  if (typeof payload === 'string') return null
  const { sub, role } = payload
  if (typeof sub !== 'string' || sub === '') return null
  const known = ROLES.find((r) => r === role)
  return known ? { id: sub, role: known } : null
}

// O segredo e a conferência chegam da composição (main.ts → createApp); nada aqui lê config nem banco.
export function createAuth(jwtSecret: string, userExists: UserExists) {
  return {
    signToken(user: { id: string; role: string }) {
      return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '8h' })
    },

    requireAuth(req: Request, res: Response, next: NextFunction) {
      const header = req.headers.authorization
      if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
      }
      let user: CurrentUser | null
      try {
        user = readClaims(jwt.verify(header.slice(7), jwtSecret))
      } catch {
        return invalidToken(res)
      }
      if (!user) return invalidToken(res)
      const current = user
      // Express 4 não captura rejeição de middleware assíncrono: a falha da consulta (banco) vai
      // explicitamente por next(err) ao tratador central (500), separada do 401 do jwt.verify.
      userExists(current.id).then((exists) => {
        if (!exists) return invalidToken(res)
        req.user = current
        next()
      }, next)
    },
  }
}

export type Auth = ReturnType<typeof createAuth>

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}
