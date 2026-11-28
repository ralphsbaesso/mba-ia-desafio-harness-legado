// Regras de fronteira e ciclo do front (gates G7, G8 e G9; spec 07). Roda pela raiz do projeto
// (`npm run depcruise`), então vale para todo arquivo de web/ (src/, vite.config.ts, configs). O
// nome de cada regra começa pelo ID do gate e o mapa regra -> ID fica em
// scripts/gates/regras-depcruise.mjs (regra nova aqui precisa de entrada lá).
// Os caminhos casam o nome como escrito no import (módulo que não resolve: openai nem está
// instalado aqui) e o caminho resolvido, para nenhuma forma escapar.
const modulo = (nomes) => [`^(${nomes})(/|$)`, `(^|/)node_modules/(${nomes})(/|$)`]

module.exports = {
  forbidden: [
    {
      // G7: o SDK da OpenAI só entra pelo adaptador da API (api/src/integrations/); nunca no front.
      name: 'g7-openai-so-em-integrations',
      severity: 'error',
      from: {},
      to: { path: modulo('(@types/)?openai') },
    },
    {
      // G8: o front não importa nada de api/ (nem só de tipo): o contrato entre os dois é o HTTP.
      name: 'g8-web-sem-api',
      severity: 'error',
      from: {},
      to: { path: '^(\\.\\./)+api(/|$)' },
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
    // O import para fora de web/ é resolvido (e acusado), mas não percorrido.
    doNotFollow: { path: ['node_modules', '^\\.\\./'] },
    exclude: { path: '^dist/' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['types', 'typings', 'module', 'main'],
    },
  },
}
