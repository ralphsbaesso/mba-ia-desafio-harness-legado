import { describe, expect, it } from 'vitest'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'
import { DomainError } from '../domain/errors'
import { CurrentUser } from '../domain/ticket'

const ticket = { id: 't1', customerId: 'c1', title: 'Fatura', description: 'Veio em dobro' }

const tickets = {
  getById: async (_user: CurrentUser, id: string) => {
    if (id !== ticket.id) throw new DomainError('not_found', 'Chamado não encontrado')
    return ticket
  },
} as unknown as TicketService

const agent: CurrentUser = { id: 'a1', role: 'agent' }

describe('SuggestionService', () => {
  it('entrega o chamado e o nome do cliente', async () => {
    const service = new SuggestionService(tickets, { findById: async () => ({ name: 'Carlos' }) })
    expect(await service.getContext(agent, 't1')).toEqual({ ticket, customerName: 'Carlos' })
  })

  it('usa "cliente" quando o cliente não existe mais', async () => {
    const service = new SuggestionService(tickets, { findById: async () => null })
    expect((await service.getContext(agent, 't1')).customerName).toBe('cliente')
  })

  it('chamado inexistente sai como not_found', async () => {
    const service = new SuggestionService(tickets, { findById: async () => null })
    await expect(service.getContext(agent, 'outro')).rejects.toMatchObject({ code: 'not_found' })
  })
})
