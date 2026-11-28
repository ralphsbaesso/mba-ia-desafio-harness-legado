import { PrismaClient } from '@prisma/client'
import { TicketCategory, TicketPriority, TicketStatus } from '../domain/ticket'

type GroupCount<K> = { key: K; count: number }

export type TicketCounts = {
  byStatus: GroupCount<TicketStatus>[]
  byCategory: GroupCount<TicketCategory | null>[]
  byPriority: GroupCount<TicketPriority | null>[]
}

export interface StatsRepository {
  countTickets(): Promise<TicketCounts>
}

export class PrismaStatsRepository implements StatsRepository {
  constructor(private prisma: PrismaClient) {}

  async countTickets() {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } }),
      this.prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } }),
    ])
    return {
      byStatus: statusRows.map((row) => ({ key: row.status, count: row._count._all })),
      byCategory: categoryRows.map((row) => ({ key: row.category, count: row._count._all })),
      byPriority: priorityRows.map((row) => ({ key: row.priority, count: row._count._all })),
    }
  }
}
