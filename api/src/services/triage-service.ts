import { Ticket, TicketCategory, TicketPriority } from '../domain/ticket'
import { TicketRepository } from '../repositories/ticket-repository'

const BATCH_SIZE = 10

type Classifier = (ticket: Ticket) => Promise<{ category: TicketCategory; priority: TicketPriority }>

export class TriageService {
  constructor(
    private tickets: Pick<TicketRepository, 'findPendingTriage' | 'update'>,
    private classify: Classifier,
  ) {}

  // Uma rodada: até 10 chamados pendentes, do mais antigo para o mais novo; cada um vira `done` ou `failed`.
  async runOnce() {
    const tickets = await this.tickets.findPendingTriage(BATCH_SIZE)

    for (const ticket of tickets) {
      try {
        const result = await this.classify(ticket)
        await this.tickets.update(ticket.id, { category: result.category, priority: result.priority, triageStatus: 'done' })
        console.log(`chamado ${ticket.id} triado: ${result.category}/${result.priority}`)
      } catch (err) {
        console.log(`falha na triagem do chamado ${ticket.id}: ${(err as { message?: unknown }).message}`)
        await this.tickets.update(ticket.id, { triageStatus: 'failed' })
      }
    }
  }
}
