import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Sem benchmarks no projeto: o padrão (**/*.bench.*) faria o knip tratar todo *.bench.ts como
    // ponto de entrada, e um arquivo ou export sem uso ali passaria pelo G10.
    benchmark: { include: [] },
    // Um it.only/describe.only não pode esconder os outros testes: com .only, a rodada falha.
    allowOnly: false,
  },
})
