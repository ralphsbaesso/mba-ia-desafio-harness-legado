import { Prisma, PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { loadConfig } from '../src/config/env'

const prisma = new PrismaClient({ datasources: { db: { url: loadConfig().databaseUrl } } })

const ADMIN_EMAIL = 'admin@balcao.dev'

// Idempotente sem mudar o schema: tudo numa transação; se a conta admin já existe, a seed já foi
// aplicada neste banco e nada é tocado (nem senhas, nem chamados já triados).
async function main() {
  let resultado: string[] | null
  try {
    resultado = await prisma.$transaction(
      async (tx) => {
        if (await tx.user.findUnique({ where: { email: ADMIN_EMAIL } })) return null
        return criarDados(tx)
      },
      // bcrypt roda dentro da transação; o padrão de 5 s do Prisma é curto em máquina lenta.
      { timeout: 30_000 },
    )
  } catch (err) {
    // Duas seeds ao mesmo tempo num banco vazio: as duas passam pela guarda, a segunda esbarra na
    // unicidade quando a primeira confirma e é desfeita inteira. O banco já está semeado. Sem o
    // admin, a colisão é outra (contas da seed removidas à mão) e continua sendo erro.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002' &&
      (await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } }))
    ) {
      console.log('seed já aplicada por outra execução simultânea; nada alterado')
      return
    }
    throw err
  }
  if (resultado) console.log(`seed ok: ${resultado.join(', ')}`)
  else console.log(`seed já aplicada (${ADMIN_EMAIL} existe); nada alterado`)
}

async function criarDados(tx: Prisma.TransactionClient) {
  const admin = await tx.user.create({
    data: {
      name: 'Admin',
      email: ADMIN_EMAIL,
      passwordHash: await bcrypt.hash('Admin@123', 10),
      role: 'admin',
    },
  })

  const agent = await tx.user.create({
    data: {
      name: 'Ana Atendente',
      email: 'agente@balcao.dev',
      passwordHash: await bcrypt.hash('Agente@123', 10),
      role: 'agent',
    },
  })

  const customer = await tx.user.create({
    data: {
      name: 'Carlos Cliente',
      email: 'cliente@balcao.dev',
      passwordHash: await bcrypt.hash('Cliente@123', 10),
      role: 'customer',
    },
  })

  await tx.ticket.create({
    data: {
      title: 'Não consigo emitir a segunda via do boleto',
      description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
      customerId: customer.id,
    },
  })

  await tx.ticket.create({
    data: {
      title: 'Erro ao salvar o perfil',
      description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
      status: 'in_progress',
      category: 'technical',
      priority: 'medium',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
      },
    },
  })

  await tx.ticket.create({
    data: {
      title: 'Dúvida sobre troca de senha',
      description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
      status: 'resolved',
      category: 'account',
      priority: 'low',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [
          { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
          { authorId: customer.id, body: 'Obrigado!' },
        ],
      },
    },
  })

  return [admin.email, agent.email, customer.email]
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
