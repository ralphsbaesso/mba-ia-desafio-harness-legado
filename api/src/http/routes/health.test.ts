import { afterEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp } from '../app'
import { HealthService } from '../../services/health-service'
import type { AuthService } from '../../services/auth-service'
import type { TicketService } from '../../services/ticket-service'
import type { AttachmentService } from '../../services/attachment-service'
import type { SuggestionService } from '../../services/suggestion-service'
import type { StatsService } from '../../services/stats-service'

// O app real (rotas, tratador de erros), com o serviço de saúde de verdade sobre um repositório falso.
// Os outros serviços não são usados por /api/health.
function appCom(healthService: HealthService) {
  return createApp({
    webOrigins: [],
    jwtSecret: 'segredo-de-teste',
    userExists: async () => true,
    healthService,
    authService: {} as AuthService,
    ticketService: {} as TicketService,
    attachmentService: {} as AttachmentService,
    suggestionService: {} as SuggestionService,
    statsService: {} as StatsService,
  })
}

const abertos: http.Server[] = []
afterEach(async () => {
  await Promise.all(abertos.splice(0).map((s) => new Promise((ok) => s.close(ok))))
})

async function pedirSaude(ping: () => Promise<void>, healthService = new HealthService({ ping })) {
  const servidor = appCom(healthService).listen(0)
  abertos.push(servidor)
  await new Promise((ok) => servidor.once('listening', ok))
  const { port } = servidor.address() as AddressInfo
  return new Promise<{ status: number; tipo: string; corpo: unknown }>((ok, falha) => {
    http
      .get({ port, path: '/api/health' }, (resposta) => {
        let texto = ''
        resposta.setEncoding('utf8')
        resposta.on('data', (parte: string) => (texto += parte))
        resposta.on('end', () => ok({ status: resposta.statusCode ?? 0, tipo: String(resposta.headers['content-type']), corpo: JSON.parse(texto) }))
      })
      .on('error', falha)
  })
}

describe('GET /api/health', () => {
  it('banco respondendo: 200 com {status, db}', async () => {
    const r = await pedirSaude(async () => {})
    expect(r).toEqual({ status: 200, tipo: 'application/json; charset=utf-8', corpo: { status: 'ok', db: 'ok' } })
  })

  it('banco fora: 503 com o corpo exato de db_unavailable (via DomainError e tratador central)', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const r = await pedirSaude(async () => {
      throw new Error('conexão recusada')
    })
    expect(r).toEqual({
      status: 503,
      tipo: 'application/json; charset=utf-8',
      corpo: { error: 'db_unavailable', message: 'Banco de dados não responde' },
    })
    log.mockRestore()
  })

  it('serviço que rejeita: o asyncHandler entrega ao tratador central, 500 internal_error', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    // O serviço real nunca rejeita (banco fora vira false); a subclasse força a rejeição sem calar o tipo.
    class ServicoQueRejeita extends HealthService {
      override async isDatabaseUp(): Promise<boolean> {
        throw new Error('inesperado')
      }
    }
    const r = await pedirSaude(async () => {}, new ServicoQueRejeita({ ping: async () => {} }))
    expect(r).toEqual({
      status: 500,
      tipo: 'application/json; charset=utf-8',
      corpo: { error: 'internal_error', message: 'Erro interno' },
    })
    log.mockRestore()
  })
})
