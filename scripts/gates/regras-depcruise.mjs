// Mapa regra do dependency-cruiser -> ID do gate (spec 06, requisito 10; spec 07). Explícito e
// versionado: o nome da regra começa pelo ID, mas o ID vem daqui. Toda regra de
// api/.dependency-cruiser.cjs e web/.dependency-cruiser.cjs tem entrada aqui (coletores.test.mjs
// confere); regra nova entra no mesmo commit.
export const REGRAS = {
  'g4-http-sem-prisma-nem-repositorio': 'G4',
  'g6-servico-sem-http': 'G6',
  'g7-openai-so-em-integrations': 'G7',
  'g8-web-sem-api': 'G8',
  'g9-sem-ciclo': 'G9',
  // Regra própria da spec 09 (fronteira da composição e das integrações).
  'r5-integracoes-so-na-composicao': 'R5',
  'r5-fabrica-prisma-so-na-composicao': 'R5',
  'r5-express-so-em-http': 'R5',
  'r5-composicao-sem-http-nem-jobs': 'R5',
  'r5-composicao-so-nas-entradas': 'R5',
}
