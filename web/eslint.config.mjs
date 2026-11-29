// Lint do front (gate G2, a parte de G1 que o tsc não vê: diretivas @ts-*, e as regras próprias de G5,
// G10, R1 e R8 do plugin local scripts/gates/plugin-eslint.mjs). Nada de estilo.
// Sem informação de tipos: as regras são sintáticas, e o lint fica rápido.
// Cobre a pasta inteira (src/, vite.config.ts e esta config); nenhum arquivo de src/ é ignorado
// (scripts/gates confere: arquivo de src/ fora do lint vira G2).
// O mapa regra -> ID dos gates fica em scripts/gates/regras-eslint.mjs: regra nova aqui precisa de entrada lá.
import tseslint from 'typescript-eslint'
import balcao from '../scripts/gates/plugin-eslint.mjs'

export default [
  { ignores: ['dist/**'] },
  {
    files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      // JSX automático (tsconfig "jsx": "react-jsx"): um `import React` sem uso é import sem uso.
      parserOptions: { jsxPragma: null },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    // Comentário de configuração (eslint-disable, /* eslint ... */) é ignorado: não esconde
    // violação. O próprio comentário vira aviso, e warning conta (--max-warnings 0).
    linterOptions: { noInlineConfig: true },
    rules: {
      // G2: variável, import, parâmetro (todos) e erro de catch sem uso. Única exceção: parâmetro
      // iniciado por "_", para assinatura imposta por framework.
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          vars: 'all',
          args: 'all',
          argsIgnorePattern: '^_',
          caughtErrors: 'all',
          ignoreRestSiblings: false,
        },
      ],
      // G2: any explícito em qualquer posição (parâmetro, retorno, `as any`, genérico, rest).
      '@typescript-eslint/no-explicit-any': ['error', { ignoreRestArgs: false }],
      // G1: @ts-ignore, @ts-nocheck e @ts-expect-error escondem erro de tipo; proibidos sem exceção.
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-expect-error': true, 'ts-check': false },
      ],
    },
  },
  {
    // G10: as tags JSDoc public, beta e alias fazem o knip ignorar export sem uso; proibidas em todo
    // arquivo.
    // R8: asserção que burla o compilador (`as never`, `as unknown as T`); proibida em todo arquivo,
    // teste inclusive.
    files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    plugins: { balcao },
    rules: { 'balcao/g10-sem-tag-que-esconde-export': 'error', 'balcao/r8-sem-assercao-que-burla-o-tipo': 'error' },
  },
  {
    // G5: o ambiente (`import.meta`) só é lido em src/config/; o resto importa a config pronta.
    // R1: endereço fixo (localhost, 127.x, 0.0.0.0, ::1, /tmp) só na config, que tem o padrão.
    files: ['src/**/*'],
    ignores: ['src/config/**'],
    plugins: { balcao },
    rules: { 'balcao/g5-ambiente-so-na-config': 'error', 'balcao/r1-sem-endereco-fixo': 'error' },
  },
]
