import { PrismaClient } from '@prisma/client'
import { loadConfig } from '../config/env'

const config = loadConfig()

export const prisma = new PrismaClient({
  datasources: { db: { url: config.databaseUrl } },
  log: config.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
})
