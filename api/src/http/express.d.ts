import type { CurrentUser } from '../domain/ticket'

// `req.user` é preenchido por requireAuth; só as rotas atrás dele o leem.
declare global {
  namespace Express {
    interface Request {
      user: CurrentUser
    }
  }
}
