import { PrismaClient } from '@prisma/client'

export interface HealthRepository {
  ping(): Promise<void>
}

export class PrismaHealthRepository implements HealthRepository {
  constructor(private prisma: PrismaClient) {}

  async ping() {
    await this.prisma.$queryRaw`SELECT 1`
  }
}
