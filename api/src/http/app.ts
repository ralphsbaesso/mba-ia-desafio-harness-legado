import express from 'express'
import cors from 'cors'
import { createHealthRoutes } from './routes/health'
import { createAuthRoutes } from './routes/auth'
import { createTicketRoutes } from './routes/tickets'
import { createAttachmentRoutes } from './routes/attachments'
import { createStatsRoutes } from './routes/stats'
import { createAuth } from './middlewares/auth'
import { errorHandler, notFoundHandler } from './errors'
import { AiSettings } from '../integrations/ai-client'
import { AuthService } from '../services/auth-service'
import { TicketService } from '../services/ticket-service'
import { AttachmentService } from '../services/attachment-service'
import { SuggestionService } from '../services/suggestion-service'
import { HealthService } from '../services/health-service'
import { StatsService } from '../services/stats-service'

type AppDeps = {
  webOrigins: string[]
  jwtSecret: string
  ai: AiSettings
  authService: AuthService
  ticketService: TicketService
  attachmentService: AttachmentService
  suggestionService: SuggestionService
  healthService: HealthService
  statsService: StatsService
}

export function createApp(deps: AppDeps) {
  const app = express()
  const auth = createAuth(deps.jwtSecret)

  // Uma origem só sai como string, para o cabeçalho de CORS ficar igual ao do legado.
  const origin = deps.webOrigins.length === 1 ? deps.webOrigins[0] : deps.webOrigins
  app.use(cors({ origin }))
  app.use(express.json())

  app.use('/api/health', createHealthRoutes(deps))
  app.use('/api/auth', createAuthRoutes({ ...deps, auth }))
  app.use('/api/tickets', createTicketRoutes({ ...deps, auth }))
  app.use('/api/attachments', createAttachmentRoutes({ ...deps, auth }))
  app.use('/api/stats', createStatsRoutes({ ...deps, auth }))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
