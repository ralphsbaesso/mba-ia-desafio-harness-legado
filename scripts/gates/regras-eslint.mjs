// Mapa regra do ESLint -> ID do gate (spec 06, requisito 10). Explícito e versionado: cada ID tem
// origem inconfundível. Toda regra ligada em api/eslint.config.mjs ou web/eslint.config.mjs tem
// entrada aqui (coletores.test.mjs confere); regra nova (R1, R2, R6, R8) entra no mesmo commit.
export const REGRAS = {
  '@typescript-eslint/no-unused-vars': 'G2',
  '@typescript-eslint/no-explicit-any': 'G2',
  // @ts-ignore, @ts-nocheck e @ts-expect-error escondem erro de tipo: é G1 no arquivo.
  '@typescript-eslint/ban-ts-comment': 'G1',
  // Regras próprias (scripts/gates/plugin-eslint.mjs), com identificador distinto das de G2.
  'balcao/g5-ambiente-so-na-config': 'G5',
  'balcao/g6-servico-sem-express-global': 'G6',
  // Tag JSDoc que faz o knip ignorar export sem uso: é G10 no arquivo.
  'balcao/g10-sem-tag-que-esconde-export': 'G10',
  // Regras próprias da spec 09 que o lint acusa (por isso entram no --rapido).
  'balcao/r1-sem-endereco-fixo': 'R1',
  'balcao/r2-prisma-client-so-em-repositorios': 'R2',
  // Regra própria da spec 18: erro em rota só por DomainError.
  'balcao/r6-erro-em-rota-so-por-domain-error': 'R6',
  // Regra própria da spec 23: asserção que burla o compilador (`as never`, `as unknown as T`).
  'balcao/r8-sem-assercao-que-burla-o-tipo': 'R8',
}
