// Verificações que ./scripts/gates.sh roda (via executar.mjs), todas em paralelo. Acrescentar
// um gate é acrescentar um objeto aqui e, se a ferramenta for nova, um coletor
// scripts/gates/<coletor>.mjs (contrato em comum.mjs).
//
//   nome      identifica a verificação; saída bruta em .balcao/gates/<execução>/<nome>.log e .json
//   rapido    true = roda também em --rapido (tipos e lint: o que o hook de pre-commit roda)
//   projeto   pasta onde o comando roda, a partir da raiz
//   ids       IDs que a verificação guarda; se a ferramenta não executa, estoura o prazo ou o
//             coletor quebra, cada um vira violação no arquivo de config. A verificação de lint
//             lista todo ID que aparece em regras-eslint.mjs
//   coletor   scripts/gates/<coletor>.mjs
//   config    arquivo de configuração da ferramenta, a partir da raiz
//   cobre     (opcional) pastas cujos arquivos com as `extensoes` a ferramenta tem de ver: arquivo
//             que ela não analisou vira violação (guarda de cobertura). Extensão sem diferenciar
//             maiúsculas: `p.TS` também é código e também tem de ser verificado
//   prazo     (opcional) segundos até a verificação ser encerrada e acusada; padrão 300
//   opcoes    (opcional) opções do coletor (ex.: semEntradaOk no tsc)
//   comando   argv, sem shell; '{saida}' vira o caminho do JSON
const TIPOS = ['ts', 'tsx', 'mts', 'cts']
const LINT = [...TIPOS, 'js', 'jsx', 'mjs', 'cjs']

export const VERIFICACOES = [
  {
    nome: 'tsc-api',
    rapido: true,
    projeto: 'api',
    ids: ['G1'],
    coletor: 'tsc',
    config: 'api/tsconfig.json',
    cobre: ['api/src'],
    extensoes: TIPOS,
    comando: ['npm', 'run', '--silent', 'typecheck', '--', '--pretty', 'false', '--listFiles'],
  },
  {
    // A API mantém skipLibCheck (os tipos do vitest não resolvem com moduleResolution node10);
    // esta segunda passada checa só as declarações próprias (.d.ts/.d.mts/.d.cts do projeto, fora
    // de node_modules e dist), com skipLibCheck desligado.
    nome: 'tsc-api-dts',
    rapido: true,
    projeto: 'api',
    ids: ['G1'],
    coletor: 'tsc',
    config: 'api/tsconfig.dts.json',
    opcoes: { semEntradaOk: true },
    comando: ['npm', 'run', '--silent', 'typecheck', '--', '-p', 'tsconfig.dts.json', '--pretty', 'false'],
  },
  {
    nome: 'tsc-web',
    rapido: true,
    projeto: 'web',
    ids: ['G1'],
    coletor: 'tsc',
    config: 'web/tsconfig.json',
    cobre: ['web/src'],
    extensoes: TIPOS,
    comando: ['npm', 'run', '--silent', 'typecheck', '--', '--pretty', 'false', '--listFiles'],
  },
  {
    nome: 'eslint-api',
    rapido: true,
    projeto: 'api',
    ids: ['G1', 'G2'],
    coletor: 'eslint',
    config: 'api/eslint.config.mjs',
    cobre: ['api/src'],
    extensoes: LINT,
    comando: ['npm', 'run', '--silent', 'lint', '--', '--format', 'json', '--output-file', '{saida}'],
  },
  {
    nome: 'eslint-web',
    rapido: true,
    projeto: 'web',
    ids: ['G1', 'G2'],
    coletor: 'eslint',
    config: 'web/eslint.config.mjs',
    cobre: ['web/src'],
    extensoes: LINT,
    comando: ['npm', 'run', '--silent', 'lint', '--', '--format', 'json', '--output-file', '{saida}'],
  },
  {
    nome: 'vitest-api',
    rapido: false,
    projeto: 'api',
    ids: ['G3'],
    coletor: 'vitest',
    config: 'api/vitest.config.mts',
    prazo: 900,
    comando: ['npm', 'run', '--silent', 'test', '--', '--reporter=json', '--outputFile={saida}'],
  },
]
