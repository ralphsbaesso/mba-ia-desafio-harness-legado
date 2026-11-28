// Regras de camada, fronteira e ciclo da API (gates G4, G6, G7 e G9, spec 07; regra própria R5, spec 09). Roda pela raiz do
// projeto (`npm run depcruise`); o nome de cada regra começa pelo ID do gate e o mapa
// regra -> ID fica em scripts/gates/regras-depcruise.mjs (regra nova aqui precisa de entrada lá).
// Os caminhos casam o nome como escrito no import (módulo que não resolve) e o caminho resolvido
// (node_modules/@types/..., node_modules/.prisma/client), para nenhuma forma escapar.
const modulo = (nomes) => [`^(${nomes})(/|$)`, `(^|/)node_modules/(${nomes})(/|$)`]
const PRISMA = modulo('@prisma/client|\\.prisma/client')
const EXPRESS_MULTER = modulo('(@types/)?(express|express-serve-static-core|multer)')
const OPENAI = modulo('(@types/)?openai')
const COMPOSICAO = '^src/composition(\\.|/|$)'

module.exports = {
  forbidden: [
    {
      // G4: a rota só fala com serviços; banco (Prisma) e repositórios ficam atrás deles.
      name: 'g4-http-sem-prisma-nem-repositorio',
      severity: 'error',
      from: { path: '^src/http/' },
      to: { path: ['^src/repositories/', ...PRISMA] },
    },
    {
      // G6: serviço não conhece HTTP (express, multer, src/http), nem só de tipo, para ser testável sem servidor.
      name: 'g6-servico-sem-http',
      severity: 'error',
      from: { path: '^src/services/' },
      to: { path: ['^src/http/', ...EXPRESS_MULTER] },
    },
    {
      // G7: o SDK da OpenAI só entra pelo adaptador de src/integrations/ (modo fake e troca de provedor num lugar só).
      name: 'g7-openai-so-em-integrations',
      severity: 'error',
      from: { pathNot: '^src/integrations/' },
      to: { path: OPENAI },
    },
    // R5 (spec 09): as fronteiras da composição valem para todo arquivo do projeto, não só para
    // src/composition.ts: um segundo ponto de montagem com outro nome (wiring.ts, composition2.ts)
    // esbarra nas mesmas regras. COMPOSICAO casa o arquivo ou a pasta (src/composition.ts,
    // src/composition/...).
    {
      // R5 (a): a integração só entra pela composição, que a injeta nos serviços como função.
      name: 'r5-integracoes-so-na-composicao',
      severity: 'error',
      from: { pathNot: [COMPOSICAO, '^src/integrations/'] },
      to: { path: '^src/integrations/' },
    },
    {
      // R5 (b): a fábrica do cliente Prisma só é chamada pela composição (um cliente por processo),
      // pela camada de dados e pelos testes de integração.
      name: 'r5-fabrica-prisma-so-na-composicao',
      severity: 'error',
      from: { pathNot: [COMPOSICAO, '^src/repositories/', '^test/'] },
      to: { path: '^src/repositories/prisma(\\.|/|$)' },
    },
    {
      // R5 (c): express e multer (e os tipos deles) só em src/http/; generaliza G6 para o resto de
      // src/ (composição, jobs, domínio, repositórios, integrações, config, main.ts).
      name: 'r5-express-so-em-http',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/http/' },
      to: { path: EXPRESS_MULTER },
    },
    {
      // R5 (d): a composição não conhece a borda: nem a camada HTTP nem o worker.
      name: 'r5-composicao-sem-http-nem-jobs',
      severity: 'error',
      from: { path: COMPOSICAO },
      to: { path: ['^src/http/', '^src/jobs/'] },
    },
    {
      // R5 (d): só as entradas (src/main.ts e o worker em src/jobs/) importam a composição; o resto
      // (rotas, serviços, prisma/, test/) recebe as dependências prontas.
      name: 'r5-composicao-so-nas-entradas',
      severity: 'error',
      from: { pathNot: ['^src/main\\.ts$', '^src/jobs/', COMPOSICAO] },
      to: { path: COMPOSICAO },
    },
    {
      // G9: nenhum ciclo de import em src/, de qualquer tamanho, inclusive só de tipos.
      name: 'g9-sem-ciclo',
      severity: 'error',
      from: { path: '^src/' },
      to: { circular: true },
    },
  ],
  options: {
    // Enxerga o import antes da compilação: `import type`, `import { type X }`, `export type {} from`
    // e `typeof import('x')` contam como dependência.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^dist/' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['types', 'typings', 'module', 'main'],
    },
  },
}
