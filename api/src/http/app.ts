import express from 'express'
import cors from 'cors'
import healthRoutes from './routes/health'
import authRoutes from './routes/auth'
import ticketRoutes from './routes/tickets'
import attachmentRoutes from './routes/attachments'
import statsRoutes from './routes/stats'
import { errorHandler, notFoundHandler } from './errors'

export function createApp(options: { webOrigins: string[] }) {
  const app = express()

  // Uma origem só sai como string, para o cabeçalho de CORS ficar igual ao do legado.
  const origin = options.webOrigins.length === 1 ? options.webOrigins[0] : options.webOrigins
  app.use(cors({ origin }))
  app.use(express.json())

  app.use('/api/health', healthRoutes)
  app.use('/api/auth', authRoutes)
  app.use('/api/tickets', ticketRoutes)
  app.use('/api/attachments', attachmentRoutes)
  app.use('/api/stats', statsRoutes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
