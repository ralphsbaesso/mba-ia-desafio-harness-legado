import { Router } from 'express'
import { asyncHandler } from '../errors'
import { Auth } from '../middlewares/auth'
import { AttachmentService } from '../../services/attachment-service'

export function createAttachmentRoutes(deps: { auth: Auth; attachmentService: AttachmentService }) {
  const router = Router()

  router.get(
    '/:id/download',
    deps.auth.requireAuth,
    asyncHandler(async (req, res) => {
      const { attachment, filePath } = await deps.attachmentService.getForDownload(req.user, req.params.id)
      const asciiName = attachment.originalName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')
      res.setHeader('Content-Type', attachment.mimeType)
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
      )
      res.sendFile(filePath)
    }),
  )

  return router
}
