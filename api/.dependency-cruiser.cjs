// Regras de camada, fronteira e ciclo da API (gates G4, G6, G7 e G9; spec 07). Roda pela raiz do
// projeto (`npm run depcruise`); o nome de cada regra começa pelo ID do gate e o mapa
// regra -> ID fica em scripts/gates/regras-depcruise.mjs (regra nova aqui precisa de entrada lá).
// Os caminhos casam o nome como escrito no import (módulo que não resolve) e o caminho resolvido
// (node_modules/@types/..., node_modules/.prisma/client), para nenhuma forma escapar.
const modulo = (nomes) => [`^(${nomes})(/|$)`, `(^|/)node_modules/(${nomes})(/|$)`]
const PRISMA = modulo('@prisma/client|\\.prisma/client')
const EXPRESS_MULTER = modulo('(@types/)?(express|express-serve-static-core|multer)')
const OPENAI = modulo('(@types/)?openai')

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
