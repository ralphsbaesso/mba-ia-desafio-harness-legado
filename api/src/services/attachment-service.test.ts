import { describe, expect, it } from 'vitest'
import { AttachmentService, UploadedFile } from './attachment-service'
import { TicketService } from './ticket-service'
import { NewAttachment } from '../repositories/attachment-repository'
import { TicketRepository } from '../repositories/ticket-repository'
import { CurrentUser, Ticket } from '../domain/ticket'

const naoUsado = () => Promise.reject(new Error('não usado neste teste'))

// O TicketService real (é ele que esconde o chamado de outro cliente) sobre um repositório falso
// que só conhece o chamado dado.
function fakeTicketService(ticket: Ticket) {
  const tickets: TicketRepository = {
    findById: async (id) => (id === ticket.id ? ticket : null),
    create: naoUsado,
    findByIdWithDetails: naoUsado,
    list: naoUsado,
    update: naoUsado,
    findPendingTriage: naoUsado,
  }
  return new TicketService(tickets, { create: naoUsado })
}

const fakeAttachments = {
  create: async (data: NewAttachment) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

const ticket: Ticket = {
  id: 't1',
  title: 'Fatura',
  description: 'Veio em dobro',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'done',
  customerId: 'c1',
  assigneeId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
}

const customer: CurrentUser = { id: 'c1', role: 'customer' }

function file(size: number, mimeType: string, originalName: string): UploadedFile {
  return { size, mimeType, originalName, content: Buffer.from('') }
}

describe('AttachmentService', () => {
  const service = new AttachmentService(fakeAttachments, fakeTicketService(ticket), 'anexos-de-teste')

  it('exige arquivo', async () => {
    await expect(service.upload(customer, 't1')).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    await expect(service.upload(customer, 't1', file(5 * 1024 * 1024 + 1, 'text/plain', 'a.txt'))).rejects.toMatchObject({
      code: 'file_too_large',
    })
  })

  it('recusa tipo não suportado', async () => {
    await expect(service.upload(customer, 't1', file(10, 'image/gif', 'a.gif'))).rejects.toMatchObject({
      code: 'unsupported_type',
    })
  })

  it('não deixa outro cliente enviar', async () => {
    await expect(service.upload({ id: 'c2', role: 'customer' }, 't1')).rejects.toMatchObject({ code: 'not_found' })
  })

  it('chamado inexistente responde antes do arquivo ausente', async () => {
    await expect(service.upload(customer, 'inexistente')).rejects.toMatchObject({ code: 'not_found' })
  })
})
