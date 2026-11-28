import { describe, expect, it } from 'vitest'
import { StatsService } from './stats-service'
import { TicketCounts } from '../repositories/stats-repository'

function serviceWith(counts: TicketCounts) {
  return new StatsService({ countTickets: async () => counts })
}

describe('StatsService', () => {
  it('sem chamados, todas as chaves saem zeradas', async () => {
    const stats = await serviceWith({ byStatus: [], byCategory: [], byPriority: [] }).getStats()
    expect(stats).toEqual({
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    })
  })

  it('preenche as contagens e conta categoria e prioridade nulas como untriaged', async () => {
    const stats = await serviceWith({
      byStatus: [
        { key: 'resolved', count: 2 },
        { key: 'open', count: 5 },
      ],
      byCategory: [
        { key: null, count: 3 },
        { key: 'billing', count: 4 },
      ],
      byPriority: [
        { key: 'urgent', count: 1 },
        { key: null, count: 6 },
      ],
    }).getStats()
    expect(stats).toEqual({
      byStatus: { open: 5, in_progress: 0, resolved: 2 },
      byCategory: { billing: 4, technical: 0, account: 0, other: 0, untriaged: 3 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 1, untriaged: 6 },
    })
    expect(Object.keys(stats.byStatus)).toEqual(['open', 'in_progress', 'resolved'])
  })
})
