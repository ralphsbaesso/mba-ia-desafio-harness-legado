import { defineConfig } from 'vitest/config'

try {
  process.loadEnvFile('.env')
} catch {}

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    // Sem benchmarks no projeto: o padrão (**/*.bench.*) faria o knip tratar todo *.bench.ts como
    // ponto de entrada, e um arquivo ou export sem uso ali passaria pelo G10.
    benchmark: { include: [] },
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.DATABASE_URL_TEST || '',
    },
  },
})
