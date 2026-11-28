import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Um it.only/describe.only não pode esconder os outros testes: com .only, a rodada falha.
    allowOnly: false,
  },
})
