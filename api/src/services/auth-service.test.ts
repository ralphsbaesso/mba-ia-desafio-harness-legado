import { describe, expect, it } from 'vitest'
import { AuthService } from './auth-service'
import { User } from '@prisma/client'
import { NewUser, UserRepository } from '../repositories/user-repository'

class FakeUserRepository implements UserRepository {
  users: User[] = []

  async findById(id: string) {
    return this.users.find((u) => u.id === id) || null
  }

  async findByEmail(email: string) {
    return this.users.find((u) => u.email === email) || null
  }

  async create(data: NewUser) {
    const user: User = { id: `u${this.users.length + 1}`, createdAt: new Date(), ...data, role: data.role ?? 'customer' }
    this.users.push(user)
    return user
  }
}

describe('AuthService', () => {
  it('cadastra cliente sem expor o hash', async () => {
    const service = new AuthService(new FakeUserRepository())
    const user = await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    expect(user).toEqual({ id: 'u1', name: 'Maria', email: 'maria@x.com', role: 'customer' })
  })

  it('recusa e-mail repetido', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    await expect(service.register({ name: 'Outra', email: 'maria@x.com', password: '12345678' })).rejects.toMatchObject({
      code: 'email_taken',
      message: 'E-mail já cadastrado',
    })
  })

  it('faz login com a senha certa e recusa a errada', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    const user = await service.login({ email: 'maria@x.com', password: '12345678' })
    expect(user.email).toBe('maria@x.com')
    await expect(service.login({ email: 'maria@x.com', password: 'errada123' })).rejects.toMatchObject({
      code: 'invalid_credentials',
      message: 'E-mail ou senha inválidos',
    })
  })

  it('valida o corpo antes de consultar, com a mensagem do primeiro problema', async () => {
    const service = new AuthService(new FakeUserRepository())
    await expect(service.register({ name: ' ', email: 'x', password: '1' })).rejects.toMatchObject({
      code: 'validation_error',
      message: 'Nome é obrigatório',
    })
    await expect(service.register({ name: 'Maria', email: 'nao-e-email', password: '12345678' })).rejects.toMatchObject({
      code: 'validation_error',
      message: 'E-mail inválido',
    })
    await expect(service.register({ name: 'Maria', email: 'maria@x.com', password: '123' })).rejects.toMatchObject({
      code: 'validation_error',
      message: 'A senha precisa ter pelo menos 8 caracteres',
    })
    await expect(service.login(undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('normaliza o e-mail no cadastro e no login', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: ' Maria ', email: ' MARIA@X.com ', password: '12345678' })
    const user = await service.login({ email: 'Maria@x.COM', password: '12345678' })
    expect(user).toEqual({ id: 'u1', name: 'Maria', email: 'maria@x.com', role: 'customer' })
  })

  it('devolve o usuário logado e recusa usuário que não existe mais', async () => {
    const service = new AuthService(new FakeUserRepository())
    const created = await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    expect(await service.getCurrentUser(created.id)).toEqual(created)
    await expect(service.getCurrentUser('sumiu')).rejects.toMatchObject({
      code: 'unauthorized',
      message: 'Usuário não encontrado',
    })
  })

  it('diz se o usuário ainda existe', async () => {
    const service = new AuthService(new FakeUserRepository())
    const created = await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    expect(await service.userExists(created.id)).toBe(true)
    expect(await service.userExists('sumiu')).toBe(false)
  })
})
