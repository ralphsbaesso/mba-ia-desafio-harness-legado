import { Router } from 'express'
import { asyncHandler } from '../errors'
import { DomainError } from '../../domain/errors'
import { HealthService } from '../../services/health-service'

export function createHealthRoutes(deps: { healthService: HealthService }) {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      if (!(await deps.healthService.isDatabaseUp())) {
        throw new DomainError('db_unavailable', 'Banco de dados não responde')
      }
      res.json({ status: 'ok', db: 'ok' })
    }),
  )

  return router
}
