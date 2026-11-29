import { afterEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import jwt from 'jsonwebtoken'
import { createApp } from '../app'
import type { UserExists } from './auth'
import { AuthService } from '../../services/auth-service'
import type { TicketService } from '../../services/ticket-service'
import type { AttachmentService } from '../../services/attachment-service'
import type { SuggestionService } from '../../services/suggestion-service'
import type { HealthService } from '../../services/health-service'
import type { StatsService } from '../../services/stats-service'

const SEGREDO = 'segredo-de-teste'
const EXISTENTE = 'u-existe'

// O repositório que o AuthService recebe, tipado pelo próprio construtor (http/ não importa repositories/).
type Usuarios = ConstructorParameters<typeof AuthService>[0]
const naoUsado = () => Promise.reject(new Error('não usado neste teste'))
// Todo id é um usuário: quem barra o apagado é o userExists, antes de chegar ao serviço.
const usuarios: Usuarios = {
  findById: async (id) => ({ id, name: 'Maria', email: 'maria@x.com', passwordHash: '', role: 'agent', createdAt: new Date(0) }),
  findByEmail: naoUsado,
  create: naoUsado,
}

// O app real (createAuth, rotas, tratador central). Só /api/auth/me chega a um serviço, o AuthService
// real sobre um repositório falso; os outros serviços não são alcançados nestes casos.
function appCom(userExists: UserExists) {
  return createApp({
    webOrigins: [],
    jwtSecret: SEGREDO,
    userExists,
    authService: new AuthService(usuarios),
    ticketService: {} as TicketService,
    attachmentService: {} as AttachmentService,
    suggestionService: {} as SuggestionService,
    healthService: {} as HealthService,
    statsService: {} as StatsService,
  })
}

const abertos: http.Server[] = []
afterEach(async () => {
  await Promise.all(abertos.splice(0).map((s) => new Promise((ok) => s.close(ok))))
})

async function subir(userExists: UserExists) {
  const servidor = appCom(userExists).listen(0)
  abertos.push(servidor)
  await new Promise((ok) => servidor.once('listening', ok))
  return (servidor.address() as AddressInfo).port
}

function pedir(port: number, path: string, token: string) {
  return new Promise<{ status: number; corpo: unknown }>((ok, falha) => {
    http
      .get({ port, path, headers: { authorization: `Bearer ${token}` } }, (resposta) => {
        let texto = ''
        resposta.setEncoding('utf8')
        resposta.on('data', (parte: string) => (texto += parte))
        resposta.on('end', () => ok({ status: resposta.statusCode ?? 0, corpo: JSON.parse(texto) }))
      })
      .on('error', falha)
  })
}

const assinar = (claims: object) => jwt.sign(claims, SEGREDO, { expiresIn: '1h' })
const existe: UserExists = async (id) => id === EXISTENTE
const TOKEN_INVALIDO = { status: 401, corpo: { error: 'unauthorized', message: 'Token inválido' } }

describe('requireAuth: claims e usuário existente', () => {
  it.each([
    ['sem sub', { role: 'agent' }],
    ['com sub vazio', { sub: '', role: 'agent' }],
    ['sem role', { sub: EXISTENTE }],
    ['com role desconhecido', { sub: EXISTENTE, role: 'root' }],
  ])('token %s: 401 Token inválido, sem consultar o usuário', async (_caso, claims) => {
    const consulta = vi.fn(existe)
    const port = await subir(consulta)
    expect(await pedir(port, '/api/tickets', assinar(claims))).toEqual(TOKEN_INVALIDO)
    expect(consulta).not.toHaveBeenCalled()
  })

  it('token de usuário apagado: 401 Token inválido nas rotas autenticadas e em /api/auth/me', async () => {
    const port = await subir(existe)
    const token = assinar({ sub: 'u-apagado', role: 'customer' })
    expect(await pedir(port, '/api/tickets', token)).toEqual(TOKEN_INVALIDO)
    expect(await pedir(port, '/api/auth/me', token)).toEqual(TOKEN_INVALIDO)
  })

  it('consulta que rejeita: 500 internal_error pelo tratador central, e o processo segue respondendo', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    let falhar = true
    const port = await subir(async (id) => {
      if (falhar) throw new Error('banco fora')
      return id === EXISTENTE
    })
    const token = assinar({ sub: EXISTENTE, role: 'agent' })
    expect(await pedir(port, '/api/tickets', token)).toEqual({
      status: 500,
      corpo: { error: 'internal_error', message: 'Erro interno' },
    })
    falhar = false
    expect((await pedir(port, '/api/auth/me', token)).status).toBe(200)
    log.mockRestore()
  })

  it('token válido de usuário existente: segue para a rota com req.user preenchido', async () => {
    const port = await subir(existe)
    const r = await pedir(port, '/api/auth/me', assinar({ sub: EXISTENTE, role: 'agent' }))
    expect(r).toEqual({ status: 200, corpo: { id: EXISTENTE, name: 'Maria', email: 'maria@x.com', role: 'agent' } })
  })
})
