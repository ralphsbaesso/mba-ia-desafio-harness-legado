import { PrismaClient } from '@prisma/client'
import { ReplyWithAuthor } from '../domain/ticket'

export interface ReplyRepository {
  create(data: { ticketId: string; authorId: string; body: string }): Promise<ReplyWithAuthor>
}

export class PrismaReplyRepository implements ReplyRepository {
  constructor(private prisma: PrismaClient) {}

  create(data: { ticketId: string; authorId: string; body: string }) {
    return this.prisma.reply.create({
      data,
      include: { author: { select: { id: true, name: true, role: true } } },
    })
  }
}
