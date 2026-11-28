import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

// O segredo chega da composição (main.ts); nada aqui lê config.
export function createAuth(jwtSecret: string) {
  return {
    signToken(user: { id: string; role: string }) {
      return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '8h' })
    },

    requireAuth(req: Request, res: Response, next: NextFunction) {
      const header = req.headers.authorization
      if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
      }
      try {
        const payload: any = jwt.verify(header.slice(7), jwtSecret)
        ;(req as any).user = { id: payload.sub, role: payload.role }
        next()
      } catch (err) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
      }
    },
  }
}

export type Auth = ReturnType<typeof createAuth>

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}
