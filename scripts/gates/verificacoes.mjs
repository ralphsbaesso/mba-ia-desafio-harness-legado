// Verificações que ./scripts/gates.sh roda (via executar.mjs), todas em paralelo. Acrescentar
// um gate é acrescentar um objeto aqui e, se a ferramenta for nova, um coletor
// scripts/gates/<coletor>.mjs (contrato em comum.mjs).
//
//   nome      identifica a verificação; saída bruta em .balcao/gates/<execução>/<nome>.log e .json
//   rapido    true = roda também em --rapido (tipos e lint: o que o hook de pre-commit roda)
//   projeto   pasta onde o comando roda, a partir da raiz
//   ids       IDs que a verificação guarda; se a ferramenta não executa, estoura o prazo ou o
//             coletor quebra, cada um vira violação no arquivo de config. A verificação de lint
//             lista G1, G2 e o ID de cada regra ligada na config do projeto (regras-eslint.mjs); a do dependency-cruiser, todo ID das
//             regras da sua config (regras-depcruise.mjs)
//   coletor   scripts/gates/<coletor>.mjs
//   config    arquivo de configuração da ferramenta, a partir da raiz
//   cobre     (opcional) pastas cujos arquivos com as `extensoes` a ferramenta tem de ver: arquivo
//             que ela não analisou vira violação (guarda de cobertura). Extensão sem diferenciar
//             maiúsculas: `p.TS` também é código e também tem de ser verificado; '*' = todo arquivo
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
    ids: ['G1', 'G2', 'G5', 'G6', 'G10', 'R1', 'R2', 'R6', 'R8'],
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
    ids: ['G1', 'G2', 'G5', 'G10', 'R1', 'R8'],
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
  {
    // Camada, fronteira e ciclo (spec 07) e a fronteira da composição (R5, spec 09). Roda pela raiz
    // do projeto: G7 e R5 valem para a API inteira.
    nome: 'depcruise-api',
    rapido: false,
    projeto: 'api',
    ids: ['G4', 'G6', 'G7', 'G9', 'R5'],
    coletor: 'depcruise',
    config: 'api/.dependency-cruiser.cjs',
    cobre: ['api/src'],
    extensoes: LINT,
    comando: ['npm', 'run', '--silent', 'depcruise', '--', '--output-type', 'json', '--output-to', '{saida}'],
  },
  {
    // Roda pela raiz do front: G8 vale também para web/vite.config.ts e as configs.
    nome: 'depcruise-web',
    rapido: false,
    projeto: 'web',
    ids: ['G7', 'G8', 'G9'],
    coletor: 'depcruise',
    config: 'web/.dependency-cruiser.cjs',
    cobre: ['web/src'],
    extensoes: LINT,
    comando: ['npm', 'run', '--silent', 'depcruise', '--', '--output-type', 'json', '--output-to', '{saida}'],
  },
  {
    // Código morto (spec 08): arquivo, export e dependência sem uso; dependência e binário não
    // declarados. O knip só escreve o JSON no stdout: o `sh` o grava no arquivo da saída (o
    // caminho vai como argumento, não dentro do texto do comando) e o stderr fica no log.
    nome: 'knip-api',
    rapido: false,
    projeto: 'api',
    ids: ['G10'],
    coletor: 'knip',
    config: 'api/knip.jsonc',
    prazo: 600,
    comando: ['sh', '-c', 'npm run --silent knip -- --reporter json > "$1"', 'knip', '{saida}'],
  },
  {
    nome: 'knip-web',
    rapido: false,
    projeto: 'web',
    ids: ['G10'],
    coletor: 'knip',
    config: 'web/knip.jsonc',
    prazo: 600,
    comando: ['sh', '-c', 'npm run --silent knip -- --reporter json > "$1"', 'knip', '{saida}'],
  },
  {
    // Arquivo sem uso que não é código (.css, .json, ...), que o knip não analisa (spec 08). Roda o
    // dependency-cruiser de novo, à parte, para ler a lista de módulos alcançados por import.
    nome: 'orfaos-api',
    rapido: false,
    projeto: 'api',
    ids: ['G10'],
    coletor: 'orfaos',
    config: 'api/.dependency-cruiser.cjs',
    cobre: ['api/src'],
    extensoes: ['*'],
    comando: ['npm', 'run', '--silent', 'depcruise', '--', '--output-type', 'json', '--output-to', '{saida}'],
  },
  {
    nome: 'orfaos-web',
    rapido: false,
    projeto: 'web',
    ids: ['G10'],
    coletor: 'orfaos',
    config: 'web/.dependency-cruiser.cjs',
    cobre: ['web/src'],
    extensoes: ['*'],
    comando: ['npm', 'run', '--silent', 'depcruise', '--', '--output-type', 'json', '--output-to', '{saida}'],
  },
  {
    // R3 (spec 09): diretiva de supressão em api/src e web/src, por busca no texto, sem depender do
    // lint (a diretiva desligaria a própria regra). O verificador é a "configuração".
    nome: 'supressao',
    rapido: false,
    projeto: '.',
    ids: ['R3'],
    coletor: 'supressao',
    config: 'scripts/gates/supressao.mjs',
    comando: ['node', 'scripts/gates/supressao.mjs', '--raiz', '.', '--saida', '{saida}'],
  },
  {
    // R4 (spec 09): todo AGENTS.md com até 60 linhas e só citando caminho que existe; o da raiz é
    // obrigatório. Determinístico: lê só a listagem do Git, nunca o que está fora dela.
    nome: 'agents-md',
    rapido: false,
    projeto: '.',
    ids: ['R4'],
    coletor: 'agents-md',
    config: 'scripts/gates/agents-md.mjs',
    comando: ['node', 'scripts/gates/agents-md.mjs', '--raiz', '.', '--saida', '{saida}'],
  },
  {
    // R7 (spec 19): o registro de incidentes confere com o histórico (hash existe, é ancestral de HEAD
    // e altera o arquivo-chave). Em clone raso, só o formato; o resto vira aviso, não violação.
    nome: 'incidentes',
    rapido: false,
    projeto: '.',
    ids: ['R7'],
    coletor: 'incidentes',
    config: 'scripts/gates/incidentes.mjs',
    comando: ['node', 'scripts/gates/incidentes.mjs', '--raiz', '.', '--saida', '{saida}'],
  },
]
