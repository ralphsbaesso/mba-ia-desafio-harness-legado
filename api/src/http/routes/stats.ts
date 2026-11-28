import { Router } from 'express'
import { asyncHandler } from '../errors'
import { Auth, requireRole } from '../middlewares/auth'
import { StatsService } from '../../services/stats-service'

export function createStatsRoutes(deps: { auth: Auth; statsService: StatsService }) {
  const router = Router()

  router.get(
    '/',
    deps.auth.requireAuth,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      res.json(await deps.statsService.getStats())
    }),
  )

  return router
}
