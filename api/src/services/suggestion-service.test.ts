import { describe, expect, it } from 'vitest'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'
import { DomainError } from '../domain/errors'
import { CurrentUser } from '../domain/ticket'

const ticket = { id: 't1', customerId: 'c1', title: 'Fatura', description: 'Veio em dobro' }

function setup(customer: { name: string } | null) {
  const calls = { getById: 0, generate: [] as unknown[] }
  const tickets = {
    getById: async (_user: CurrentUser, id: string) => {
      calls.getById++
      if (id !== ticket.id) throw new DomainError('not_found', 'Chamado não encontrado')
      return ticket
    },
  } as unknown as TicketService
  const service = new SuggestionService(tickets, { findById: async () => customer }, async (input) => {
    calls.generate.push(input)
    return `sugestão para ${input.customerName}`
  })
  return { service, calls }
}

const agent: CurrentUser = { id: 'a1', role: 'agent' }
const customer: CurrentUser = { id: 'c1', role: 'customer' }

describe('SuggestionService', () => {
  it('recusa cliente antes de buscar o chamado, mesmo se ele não existe', async () => {
    const { service, calls } = setup({ name: 'Carlos' })
    for (const id of ['t1', 'inexistente']) {
      await expect(service.suggest(customer, id)).rejects.toMatchObject({
        code: 'forbidden',
        message: 'Só atendentes e admins podem pedir sugestão',
      })
    }
    expect(calls.getById).toBe(0)
    expect(calls.generate).toEqual([])
  })

  it('chamado inexistente sai como not_found sem chamar o gerador', async () => {
    const { service, calls } = setup({ name: 'Carlos' })
    await expect(service.suggest(agent, 'inexistente')).rejects.toMatchObject({ code: 'not_found' })
    expect(calls.generate).toEqual([])
  })

  it('devolve o texto do gerador, com nome do cliente, título e descrição', async () => {
    const { service, calls } = setup({ name: 'Carlos' })
    expect(await service.suggest(agent, 't1')).toBe('sugestão para Carlos')
    expect(calls.generate).toEqual([{ customerName: 'Carlos', title: 'Fatura', description: 'Veio em dobro' }])
  })

  it('usa "cliente" quando o cliente não existe mais', async () => {
    const { service } = setup(null)
    expect(await service.suggest({ id: 'adm', role: 'admin' }, 't1')).toBe('sugestão para cliente')
  })
})
