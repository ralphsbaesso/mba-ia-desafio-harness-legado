import { CurrentUser } from '../domain/ticket'
import { TicketService } from './ticket-service'

export class SuggestionService {
  constructor(
    private tickets: TicketService,
    private users: { findById(id: string): Promise<{ name: string } | null> },
  ) {}

  // O que a sugestão de resposta precisa: o chamado (com a mesma checagem de acesso) e o nome do cliente.
  async getContext(user: CurrentUser, ticketId: string) {
    const ticket = await this.tickets.getById(user, ticketId)
    const customer = await this.users.findById(ticket.customerId)
    return { ticket, customerName: customer ? customer.name : 'cliente' }
  }
}
