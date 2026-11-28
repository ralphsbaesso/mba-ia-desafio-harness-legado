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
        const payload = jwt.verify(header.slice(7), jwtSecret)
        // Como no legado, o formato das claims não é conferido: o token vem de signToken ({ sub, role }).
        const claims: jwt.JwtPayload = typeof payload === 'string' ? {} : payload
        req.user = { id: claims.sub as string, role: claims.role }
        next()
      } catch {
        return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
      }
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
