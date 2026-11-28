import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { DomainError } from '../domain/errors'
import { UserRepository } from '../repositories/user-repository'

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres'),
})

const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
})

function serializeUser(user: { id: string; name: string; email: string; role: string }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

// A validação vem antes de qualquer consulta, com a mensagem do primeiro problema, como era na rota.
function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw new DomainError('validation_error', parsed.error.issues[0].message)
  }
  return parsed.data
}

export class AuthService {
  constructor(private users: UserRepository) {}

  async register(body: unknown) {
    const input = parse(registerSchema, body)
    const existing = await this.users.findByEmail(input.email)
    if (existing) throw new DomainError('email_taken', 'E-mail já cadastrado')
    const passwordHash = await bcrypt.hash(input.password, 10)
    const user = await this.users.create({ name: input.name, email: input.email, passwordHash, role: 'customer' })
    return serializeUser(user)
  }

  async login(body: unknown) {
    const input = parse(loginSchema, body)
    const user = await this.users.findByEmail(input.email)
    if (!user) throw new DomainError('invalid_credentials', 'E-mail ou senha inválidos')
    const ok = await bcrypt.compare(input.password, user.passwordHash)
    if (!ok) throw new DomainError('invalid_credentials', 'E-mail ou senha inválidos')
    return serializeUser(user)
  }

  // Conferida por requireAuth a cada requisição autenticada: o token de um usuário apagado deixa de valer.
  async userExists(id: string) {
    return (await this.users.findById(id)) !== null
  }

  async getCurrentUser(id: string) {
    const user = await this.users.findById(id)
    if (!user) throw new DomainError('unauthorized', 'Usuário não encontrado')
    return serializeUser(user)
  }
}
