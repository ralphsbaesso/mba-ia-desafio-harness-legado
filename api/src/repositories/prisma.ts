import { Prisma, PrismaClient } from '@prisma/client'

// Único lugar que cria cliente Prisma em src/; quem chama (a composição) decide URL e log.
export function createPrismaClient(databaseUrl: string, log?: Prisma.LogLevel[]) {
  return new PrismaClient({ datasources: { db: { url: databaseUrl } }, log })
}
