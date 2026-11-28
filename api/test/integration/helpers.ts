import { loadConfig } from '../../src/config/env'
import { createPrismaClient } from '../../src/repositories/prisma'
import { PrismaAttachmentRepository } from '../../src/repositories/attachment-repository'
import { PrismaReplyRepository } from '../../src/repositories/reply-repository'
import { PrismaTicketRepository } from '../../src/repositories/ticket-repository'
import { PrismaUserRepository } from '../../src/repositories/user-repository'

// Mesmo log que a API usava fora de development (os testes rodam com NODE_ENV=test).
export const prisma = createPrismaClient(loadConfig().databaseUrl, ['error'])

export const ticketRepository = new PrismaTicketRepository(prisma)
export const replyRepository = new PrismaReplyRepository(prisma)
export const attachmentRepository = new PrismaAttachmentRepository(prisma)
export const userRepository = new PrismaUserRepository(prisma)

export async function cleanDatabase() {
  await prisma.attachment.deleteMany()
  await prisma.reply.deleteMany()
  await prisma.ticket.deleteMany()
  await prisma.user.deleteMany()
}
