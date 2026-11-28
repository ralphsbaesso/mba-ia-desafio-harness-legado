import { describe, expect, it, vi } from 'vitest'
import { HealthService } from './health-service'

describe('HealthService', () => {
  it('banco respondendo', async () => {
    const service = new HealthService({ ping: async () => {} })
    expect(await service.isDatabaseUp()).toBe(true)
  })

  it('banco fora: registra no log e responde false', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = new Error('conexão recusada')
    const service = new HealthService({
      ping: async () => {
        throw err
      },
    })
    expect(await service.isDatabaseUp()).toBe(false)
    expect(log).toHaveBeenCalledWith('health: banco fora', err)
    log.mockRestore()
  })
})
