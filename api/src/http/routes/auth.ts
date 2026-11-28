import { Router } from 'express'
import { asyncHandler } from '../errors'
import { Auth } from '../middlewares/auth'
import { AuthService } from '../../services/auth-service'

export function createAuthRoutes(deps: { auth: Auth; authService: AuthService }) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const user = await deps.authService.register(req.body)
      res.status(201).json(user)
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const user = await deps.authService.login(req.body)
      res.json({ token: deps.auth.signToken(user), user })
    }),
  )

  router.get(
    '/me',
    deps.auth.requireAuth,
    asyncHandler(async (req, res) => {
      res.json(await deps.authService.getCurrentUser(req.user.id))
    }),
  )

  return router
}
