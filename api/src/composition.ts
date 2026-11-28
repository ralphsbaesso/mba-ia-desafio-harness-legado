import { Config } from './config/env'
import { AiSettings, classifyTicket, suggestReply } from './integrations/ai-client'
import { createPrismaClient } from './repositories/prisma'
import { PrismaAttachmentRepository } from './repositories/attachment-repository'
import { PrismaHealthRepository } from './repositories/health-repository'
import { PrismaReplyRepository } from './repositories/reply-repository'
import { PrismaStatsRepository } from './repositories/stats-repository'
import { PrismaTicketRepository } from './repositories/ticket-repository'
import { PrismaUserRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'
import { SuggestionService } from './services/suggestion-service'
import { TicketService } from './services/ticket-service'
import { TriageService } from './services/triage-service'

// Ponto de composição: monta repositórios e serviços a partir da config. Não conhece HTTP; quem
// monta o app é main.ts. Cada processo (API e worker) cria o seu cliente Prisma por aqui.

// Único ponto que monta as configurações de IA, usado pela API (sugestão) e pelo worker (triagem).
function aiSettings(config: Config): AiSettings {
  return { mode: config.aiMode, apiKey: config.openaiApiKey }
}

export function createApiServices(config: Config) {
  const ai = aiSettings(config)
  const prisma = createPrismaClient(config.databaseUrl, config.nodeEnv === 'development' ? ['warn', 'error'] : ['error'])
  const users = new PrismaUserRepository(prisma)
  const ticketService = new TicketService(new PrismaTicketRepository(prisma), new PrismaReplyRepository(prisma))
  const authService = new AuthService(users)

  return {
    authService,
    // Conferência do requireAuth (o usuário do token ainda existe), injetada no createAuth por createApp.
    userExists: (id: string) => authService.userExists(id),
    ticketService,
    attachmentService: new AttachmentService(new PrismaAttachmentRepository(prisma), ticketService, config.uploadDir),
    suggestionService: new SuggestionService(ticketService, users, (input) => suggestReply(input, ai)),
    healthService: new HealthService(new PrismaHealthRepository(prisma)),
    statsService: new StatsService(new PrismaStatsRepository(prisma)),
  }
}

// O worker do legado criava o cliente sem opção de log; continua assim.
export function createTriageService(config: Config) {
  const prisma = createPrismaClient(config.databaseUrl)
  const ai = aiSettings(config)
  return new TriageService(new PrismaTicketRepository(prisma), (ticket) => classifyTicket(ticket, ai))
}
