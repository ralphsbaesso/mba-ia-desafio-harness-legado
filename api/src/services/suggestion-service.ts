import { DomainError } from '../domain/errors'
import { CurrentUser } from '../domain/ticket'
import { TicketService } from './ticket-service'

type ReplyGenerator = (input: { customerName: string; title: string; description: string }) => Promise<string | null>

export class SuggestionService {
  constructor(
    private tickets: TicketService,
    private users: { findById(id: string): Promise<{ name: string } | null> },
    private generate: ReplyGenerator,
  ) {}

  // Cliente é recusado antes de qualquer busca: pedir sugestão para chamado inexistente dá 403, não 404.
  async suggest(user: CurrentUser, ticketId: string) {
    if (user.role === 'customer') {
      throw new DomainError('forbidden', 'Só atendentes e admins podem pedir sugestão')
    }
    const ticket = await this.tickets.getById(user, ticketId)
    const customer = await this.users.findById(ticket.customerId)
    const customerName = customer ? customer.name : 'cliente'
    return this.generate({ customerName, title: ticket.title, description: ticket.description })
  }
}
