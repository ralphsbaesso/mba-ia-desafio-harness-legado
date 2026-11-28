import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TriageService } from './triage-service'
import { Ticket } from '../domain/ticket'
import { TicketUpdate } from '../repositories/ticket-repository'

function pending(id: string, title: string): Ticket {
  const now = new Date(2024, 0, 1)
  return {
    id,
    title,
    description: 'Descrição do chamado',
    status: 'open',
    category: null,
    priority: null,
    triageStatus: 'pending',
    customerId: 'c1',
    assigneeId: null,
    createdAt: now,
    updatedAt: now,
  }
}

describe('TriageService', () => {
  let log: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    log.mockRestore()
  })

  it('pede um lote de 10 e marca cada chamado como done ou failed', async () => {
    const updates: [string, TicketUpdate][] = []
    let limit = 0
    const repo = {
      findPendingTriage: async (n: number) => {
        limit = n
        return [pending('t1', 'Fatura em dobro'), pending('t2', '[falha-ia] quebra')]
      },
      update: async (id: string, data: TicketUpdate) => {
        updates.push([id, data])
        return pending(id, '')
      },
    }
    const service = new TriageService(repo, async (ticket) => {
      if (ticket.title.startsWith('[falha-ia]')) throw new Error('classificacao falhou')
      return { category: 'billing', priority: 'urgent' }
    })

    await service.runOnce()

    expect(limit).toBe(10)
    expect(updates).toEqual([
      ['t1', { category: 'billing', priority: 'urgent', triageStatus: 'done' }],
      ['t2', { triageStatus: 'failed' }],
    ])
    expect(log.mock.calls).toEqual([
      ['chamado t1 triado: billing/urgent'],
      ['falha na triagem do chamado t2: classificacao falhou'],
    ])
  })
})
