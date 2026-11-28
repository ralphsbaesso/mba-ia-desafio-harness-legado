import { Router } from 'express'
import multer from 'multer'
import OpenAI from 'openai'
import { asyncHandler, HttpError } from '../errors'
import { Auth } from '../middlewares/auth'
import { TicketService } from '../../services/ticket-service'
import { AttachmentService, UploadedFile } from '../../services/attachment-service'
import { SuggestionService } from '../../services/suggestion-service'
import { AiSettings } from '../../integrations/ai-client'

type TicketRoutesDeps = {
  auth: Auth
  ai: AiSettings
  ticketService: TicketService
  attachmentService: AttachmentService
  suggestionService: SuggestionService
}

const upload = multer({ storage: multer.memoryStorage() })

export function toTicketJson(t: any) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    category: t.category,
    priority: t.priority,
    triageStatus: t.triageStatus,
    customerId: t.customerId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }
}

function toReplyJson(r: any) {
  return {
    id: r.id,
    ticketId: r.ticketId,
    authorId: r.authorId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    author: r.author,
  }
}

function toUploadedFile(file: Express.Multer.File | undefined): UploadedFile | undefined {
  if (!file) return undefined
  return { originalName: file.originalname, mimeType: file.mimetype, size: file.size, content: file.buffer }
}

export function createTicketRoutes(deps: TicketRoutesDeps) {
  const { ai, ticketService, attachmentService, suggestionService } = deps
  const router = Router()

  router.use(deps.auth.requireAuth)

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const result = await ticketService.list(req.user, req.query)
      res.json({ ...result, items: result.items.map(toTicketJson) })
    }),
  )

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.create(req.user, req.body)
      res.status(201).json(toTicketJson(ticket))
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.getDetails(req.user, req.params.id)
      res.json({
        ...toTicketJson(ticket),
        replies: ticket.replies.map(toReplyJson),
        attachments: ticket.attachments,
      })
    }),
  )

  router.post(
    '/:id/assign',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.assign(req.user, req.params.id)
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/resolve',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.resolve(req.user, req.params.id)
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/replies',
    asyncHandler(async (req, res) => {
      const reply = await ticketService.addReply(req.user, req.params.id, req.body)
      res.status(201).json(toReplyJson(reply))
    }),
  )

  router.post(
    '/:id/attachments',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      const attachment = await attachmentService.upload(req.user, req.params.id, toUploadedFile(req.file))
      res.status(201).json(attachment)
    }),
  )

  router.post(
    '/:id/suggest-reply',
    asyncHandler(async (req, res) => {
      if (req.user.role === 'customer') {
        throw new HttpError(403, 'forbidden', 'Só atendentes e admins podem pedir sugestão')
      }
      const { ticket, customerName } = await suggestionService.getContext(req.user, req.params.id)

      if (ai.mode === 'openai') {
        const openai = new OpenAI({ apiKey: ai.apiKey })
        const completion = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'Você é um atendente de suporte. Escreva uma resposta curta e educada, em português, para o chamado.',
            },
            { role: 'user', content: `Cliente: ${customerName}\nTítulo: ${ticket.title}\n\n${ticket.description}` },
          ],
        })
        return res.json({ suggestion: completion.choices[0].message.content })
      }

      res.json({
        suggestion: `Olá, ${customerName}! Recebemos o seu chamado "${ticket.title}" e a nossa equipe já está analisando.`,
      })
    }),
  )

  return router
}
