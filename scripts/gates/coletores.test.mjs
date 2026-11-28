// Testes dos coletores e do executor com saídas reais gravadas (scripts/gates/fixtures/, caminho
// da raiz trocado por /repo). Rodar: node --test scripts/gates/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { coletar as tsc } from './tsc.mjs'
import { coletar as eslint } from './eslint.mjs'
import { coletar as vitest } from './vitest.mjs'
import { coletar as depcruise } from './depcruise.mjs'
import { REGRAS } from './regras-eslint.mjs'
import { REGRAS as REGRAS_DC } from './regras-depcruise.mjs'
import { coletarUma, consolidar, listarFontes, resumo, rodar } from './executar.mjs'
import { VERIFICACOES } from './verificacoes.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const RAIZ = path.resolve(AQUI, '../..')
const fixture = (nome) => fs.readFileSync(path.join(AQUI, 'fixtures', nome), 'utf8')
const linhas = (registros) => consolidar(registros)

function entrada(extra) {
  return { raiz: '/repo', projeto: 'api', ids: ['G1'], config: 'api/tsconfig.json', codigo: 0, saida: null, log: '', fontes: [], opcoes: {}, ...extra }
}

// --- tsc (G1)

test('tsc: erro com arquivo vira G1 com caminho a partir da raiz', () => {
  const r = tsc(entrada({ codigo: 2, log: fixture('tsc-api-erros.txt') }))
  assert.deepEqual(linhas(r), ['G1 api/src/zz/erro.ts', 'G1 api/src/zz/outro.ts'])
  assert.equal(r.length, 3)
  assert.match(r[0].detalhe, /^1:14 TS2322 Type 'string' is not assignable/)
})

test('tsc: mensagem de várias linhas fica num registro só, no front', () => {
  const r = tsc(entrada({ projeto: 'web', config: 'web/tsconfig.json', codigo: 2, log: fixture('tsc-web-erros.txt') }))
  assert.deepEqual(linhas(r), ['G1 web/src/ZzTela.tsx'])
  assert.equal(r.length, 2)
  assert.match(r[1].detalhe, /Types of property 'a' are incompatible\. Type 'string' is not assignable to type 'number'\.$/)
})

test('tsc: erro sem arquivo cai no tsconfig', () => {
  const r = tsc(entrada({ codigo: 1, log: fixture('tsc-global.txt') }))
  assert.deepEqual(linhas(r), ['G1 api/tsconfig.json'])
  assert.match(r[0].detalhe, /^TS6046 /)
})

test('tsc: ferramenta que não executou vira G1 no tsconfig', () => {
  const r = tsc(entrada({ codigo: 127, log: 'sh: 1: tsc: not found\n' }))
  assert.deepEqual(linhas(r), ['G1 api/tsconfig.json'])
  assert.match(r[0].detalhe, /código 127.*tsc: not found/)
})

test('tsc: guarda acusa arquivo de src/ que o tsc não listou (--listFiles)', () => {
  const web = { projeto: 'web', config: 'web/tsconfig.json', codigo: 2, log: fixture('tsc-web-listfiles.txt') }
  const fontes = ['web/src/.oculto/n3.ts', 'web/src/ZzErro.ts', 'web/src/config/index.ts', 'web/src/main.tsx']
  const r = tsc(entrada({ ...web, fontes }))
  assert.deepEqual(linhas(r), ['G1 web/src/.oculto/n3.ts', 'G1 web/src/ZzErro.ts'])
  assert.match(r.find((x) => /oculto/.test(x.arquivo)).detalhe, /fora da verificação de tipos/)
})

test('tsc: guarda sem lista de arquivos (git falhou) é violação na config', () => {
  const r = tsc(entrada({ codigo: 0, log: '', fontes: null }))
  assert.deepEqual(linhas(r), ['G1 api/tsconfig.json'])
})

test('tsc: passada dos .d.ts próprios sem nenhum .d.ts não é erro (semEntradaOk)', () => {
  const dts = { config: 'api/tsconfig.dts.json', codigo: 2, log: fixture('tsc-dts-sem-entrada.txt') }
  assert.deepEqual(tsc(entrada({ ...dts, opcoes: { semEntradaOk: true } })), [])
  assert.deepEqual(linhas(tsc(entrada(dts))), ['G1 api/tsconfig.dts.json'])
})

test('tsc: TS18003 só é aceito quando é o único erro do log', () => {
  const log = `${fixture('tsc-dts-sem-entrada.txt')}error TS5023: Unknown compiler option 'x'.\n`
  const r = tsc(entrada({ config: 'api/tsconfig.dts.json', codigo: 2, log, opcoes: { semEntradaOk: true } }))
  assert.deepEqual(linhas(r), ['G1 api/tsconfig.dts.json'])
  assert.equal(r.length, 2)
})

// --- ESLint (G2 e as diretivas @ts-* de G1)

const lint = (extra) => entrada({ projeto: 'web', ids: ['G1', 'G2'], config: 'web/eslint.config.mjs', ...extra })

test('eslint: cada mensagem vira G2 no arquivo, inclusive erro fatal de parsing', () => {
  const r = eslint(lint({ codigo: 1, saida: fixture('eslint-web.json') }))
  assert.deepEqual(linhas(r), ['G2 web/src/zz-lint.tsx', 'G2 web/src/zz-quebrado.ts'])
  const detalhes = r.map((x) => x.detalhe).join('\n')
  for (const esperado of [
    /'useState' is defined but never used/, // import sem uso
    /'a' is defined but never used\. Allowed unused args/, // primeiro parâmetro sem uso
    /'e' is defined but never used/, // erro de catch sem uso
    /'v' is assigned a value but never used/, // variável sem uso
    /no-explicit-any/, // Array<any> e `as any`
    /erro-fatal Parsing error/,
  ]) {
    assert.match(detalhes, esperado)
  }
  assert.equal(r.filter((x) => /no-explicit-any/.test(x.detalhe)).length, 2)
  assert.doesNotMatch(detalhes, /'_x'/)
})

test('eslint: eslint-disable não esconde nada e @ts-nocheck/@ts-ignore saem como G1', () => {
  const r = eslint(lint({ projeto: 'api', config: 'api/eslint.config.mjs', codigo: 1, saida: fixture('eslint-api-diretivas.json') }))
  assert.deepEqual(linhas(r), [
    'G1 api/src/zz/ignora.ts',
    'G1 api/src/zz/sem-checagem.ts',
    'G2 api/src/zz/desligado.ts',
    'G2 api/src/zz/proxima-linha.ts',
  ])
  const desligado = r.filter((x) => x.arquivo === 'api/src/zz/desligado.ts').map((x) => x.detalhe).join('\n')
  assert.match(desligado, /no-explicit-any/)
  assert.match(desligado, /'nada' is assigned a value but never used/)
  assert.match(desligado, /sem-regra \(warning\) '\/\* eslint-disable \*\/' has no effect/)
})

test('eslint: warning também é violação', () => {
  const saida = JSON.stringify([
    { filePath: '/repo/web/src/a.ts', messages: [{ ruleId: '@typescript-eslint/no-explicit-any', severity: 1, message: 'm', line: 1, column: 1 }] },
  ])
  const r = eslint(lint({ codigo: 1, saida }))
  assert.deepEqual(linhas(r), ['G2 web/src/a.ts'])
  assert.match(r[0].detalhe, /\(warning\)/)
})

test('eslint: regra fora do mapa não some e avisa', () => {
  const saida = JSON.stringify([{ filePath: '/repo/web/src/a.ts', messages: [{ ruleId: 'regra-nova', severity: 2, message: 'm', line: 2, column: 3 }] }])
  const r = eslint(lint({ codigo: 1, saida }))
  assert.deepEqual(linhas(r), ['G2 web/src/a.ts'])
  assert.match(r[0].detalhe, /fora do mapa/)
})

test('eslint: config quebrada (sem JSON) vira violação de cada ID na config', () => {
  const r = eslint(lint({ codigo: 2, log: fixture('eslint-sem-config.log') }))
  assert.deepEqual(linhas(r), ['G1 web/eslint.config.mjs', 'G2 web/eslint.config.mjs'])
  assert.match(r[0].detalhe, /não gravou a saída JSON.*ENOENT/)
})

test('eslint: código 2 com JSON gravado ainda acusa a quebra', () => {
  assert.deepEqual(linhas(eslint(lint({ codigo: 2, saida: '[]' }))), ['G1 web/eslint.config.mjs', 'G2 web/eslint.config.mjs'])
})

test('eslint: JSON inválido vira violação na config', () => {
  assert.deepEqual(linhas(eslint(lint({ codigo: 1, saida: '[{' }))), ['G1 web/eslint.config.mjs', 'G2 web/eslint.config.mjs'])
})

test('eslint: guarda acusa arquivo de src/ que o lint não analisou', () => {
  const fontes = ['web/src/main.tsx', 'web/src/zz-lint.tsx', 'web/src/zz-quebrado.ts']
  const r = eslint(lint({ codigo: 1, saida: fixture('eslint-web.json'), fontes: [...fontes, 'web/src/.oculto/x.ts'] }))
  assert.ok(linhas(r).includes('G2 web/src/.oculto/x.ts'))
  assert.match(r.find((x) => x.arquivo === 'web/src/.oculto/x.ts').detalhe, /fora da análise do lint/)
})

test('eslint: link simbólico quebrado vira G2 nele mesmo, inclusive quando o ESLint aborta', () => {
  const r = eslint(lint({ codigo: 2, log: 'Oops! Something went wrong! ENOENT', quebrados: ['web/src/utils/ligacao.ts'] }))
  assert.deepEqual(linhas(r), ['G1 web/eslint.config.mjs', 'G2 web/eslint.config.mjs', 'G2 web/src/utils/ligacao.ts'])
  assert.match(r[0].detalhe, /link simbólico quebrado/)
})

test('eslint: toda regra ligada nas configs de api/ e web/ tem ID no mapa', async () => {
  for (const projeto of ['api', 'web']) {
    const config = (await import(pathToFileURL(path.join(RAIZ, projeto, 'eslint.config.mjs')).href)).default
    const ligadas = config.flatMap((bloco) =>
      Object.entries(bloco.rules ?? {})
        .filter(([, nivel]) => ![0, 'off'].includes(Array.isArray(nivel) ? nivel[0] : nivel))
        .map(([regra]) => regra),
    )
    assert.ok(ligadas.length > 0, `${projeto}: nenhuma regra ligada`)
    for (const regra of ligadas) assert.ok(Object.hasOwn(REGRAS, regra), `${projeto}: regra ${regra} sem ID em regras-eslint.mjs`)
  }
})

test('eslint: os IDs guardados por cada verificação de lint são G1, G2 e os das regras ligadas no projeto', async () => {
  for (const projeto of ['api', 'web']) {
    const v = VERIFICACOES.find((x) => x.coletor === 'eslint' && x.projeto === projeto)
    const config = (await import(pathToFileURL(path.join(RAIZ, projeto, 'eslint.config.mjs')).href)).default
    const ligadas = config.flatMap((bloco) =>
      Object.entries(bloco.rules ?? {})
        .filter(([, nivel]) => ![0, 'off'].includes(Array.isArray(nivel) ? nivel[0] : nivel))
        .map(([regra]) => REGRAS[regra]),
    )
    assert.deepEqual([...v.ids].sort(), [...new Set(['G1', 'G2', ...ligadas])].sort(), v.nome)
  }
})

// --- vitest (G3)

const testes = (extra) => entrada({ ids: ['G3'], config: 'api/vitest.config.mts', ...extra })

test('vitest: teste falhando e arquivo que não carrega viram G3 no arquivo de teste', () => {
  const r = vitest(testes({ codigo: 1, saida: fixture('vitest-falha.json') }))
  assert.deepEqual(linhas(r), ['G3 api/src/zz/nao-carrega.test.ts', 'G3 api/src/zz/quebra.test.ts'])
  assert.match(r.find((x) => /nao-carrega/.test(x.arquivo)).detalhe, /^não carregou: Cannot find module '\.\/nao-existe'/)
  assert.match(r.find((x) => /quebra/.test(x.arquivo)).detalhe, /teste "falha": AssertionError: expected 1 to be 2/)
})

test('vitest: arquivo em que nenhum teste rodou (skip/todo) vira G3; it.skip ao lado de teste que roda, não', () => {
  const r = vitest(testes({ codigo: 0, saida: fixture('vitest-pulados.json') }))
  assert.deepEqual(linhas(r), ['G3 api/src/utils/w2b.test.ts', 'G3 api/src/utils/w4.test.ts'])
  assert.match(r[0].detalhe, /nenhum teste executado neste arquivo/)
})

test('vitest: zero testes encontrados é falha', () => {
  const r = vitest(testes({ codigo: 1, saida: fixture('vitest-vazio.json') }))
  assert.deepEqual(linhas(r), ['G3 api/vitest.config.mts'])
  assert.match(r[0].detalhe, /nenhum teste encontrado/)
})

test('vitest: tudo passando não gera registro', () => {
  const saida = JSON.stringify({ numTotalTests: 1, success: true, testResults: [{ name: '/repo/api/src/a.test.ts', status: 'passed', assertionResults: [{ title: 't', status: 'passed' }] }] })
  assert.deepEqual(vitest(testes({ codigo: 0, saida })), [])
})

test('vitest: código != 0 sem arquivo culpado cai na config', () => {
  const saida = JSON.stringify({ numTotalTests: 1, success: false, testResults: [{ name: '/repo/api/src/a.test.ts', status: 'passed', assertionResults: [{ title: 't', status: 'passed' }] }] })
  assert.deepEqual(linhas(vitest(testes({ codigo: 1, saida }))), ['G3 api/vitest.config.mts'])
})

test('vitest: sem JSON (não executou) vira G3 na config', () => {
  assert.deepEqual(linhas(vitest(testes({ codigo: 127, log: 'sh: 1: vitest: not found' }))), ['G3 api/vitest.config.mts'])
})

// --- dependency-cruiser (G4, G6, G7, G8, G9)

const dc = (projeto, extra) => {
  const v = VERIFICACOES.find((x) => x.coletor === 'depcruise' && x.projeto === projeto)
  return entrada({ projeto, ids: v.ids, config: v.config, ...extra })
}

test('depcruise: legado da API acusa rota com repositório/Prisma, serviço com http/express, openai na rota e o ciclo', () => {
  const r = depcruise(dc('api', { codigo: 0, saida: fixture('depcruise-api.json') }))
  assert.deepEqual(linhas(r), [
    'G4 api/src/http/routes/attachments.ts',
    'G4 api/src/http/routes/auth.ts',
    'G4 api/src/http/routes/health.ts',
    'G4 api/src/http/routes/stats.ts',
    'G4 api/src/http/routes/tickets.ts',
    'G6 api/src/services/attachment-service.test.ts',
    'G6 api/src/services/attachment-service.ts',
    'G6 api/src/services/ticket-service.test.ts',
    'G6 api/src/services/ticket-service.ts',
    'G7 api/src/http/routes/tickets.ts',
    'G9 api/src/services/notification-service.ts',
    'G9 api/src/services/ticket-service.ts',
  ])
  // import só de tipo (import type { Request } from 'express') resolvido para node_modules
  assert.match(r.find((x) => x.id === 'G6' && x.arquivo === 'api/src/services/attachment-service.ts' && /express/.test(x.detalhe)).detalhe, /importa node_modules\/express/)
})

test('depcruise: no front, openai que não resolve é G7, import de api/ é G8 e o ciclo de 3 (com tipo) cita os 3 arquivos', () => {
  const r = depcruise(dc('web', { codigo: 0, saida: fixture('depcruise-web.json') }))
  assert.deepEqual(linhas(r), [
    'G7 web/src/zz-ia.ts',
    'G8 web/src/api/tickets.ts',
    'G8 web/src/pages/TicketDetailPage.tsx',
    'G9 web/src/components/ZzDois.tsx',
    'G9 web/src/components/ZzTres.tsx',
    'G9 web/src/components/ZzUm.tsx',
  ])
  assert.match(r.find((x) => x.id === 'G8').detalhe, /importa \.\.\/api\/src\/domain\/ticket\.ts/)
})

test('depcruise: guarda acusa arquivo de src/ fora da análise, por ID da verificação', () => {
  const r = depcruise(dc('web', { codigo: 0, saida: fixture('depcruise-web.json'), fontes: ['web/src/main.tsx', 'web/src/ZZ.TS'] }))
  const fora = r.filter((x) => x.arquivo === 'web/src/ZZ.TS')
  assert.deepEqual(fora.map((x) => x.id), ['G7', 'G8', 'G9'])
  assert.match(fora[0].detalhe, /fora da análise de dependências/)
})

test('depcruise: sem o binário (sem JSON) sai uma violação por ID no arquivo de configuração', () => {
  const r = depcruise(dc('api', { codigo: 127, log: 'sh: 1: depcruise: not found\n' }))
  assert.deepEqual(linhas(r), ['G4 api/.dependency-cruiser.cjs', 'G6 api/.dependency-cruiser.cjs', 'G7 api/.dependency-cruiser.cjs', 'G9 api/.dependency-cruiser.cjs'])
  assert.match(r[0].detalhe, /não executou.*depcruise: not found/)
})

test('depcruise: código != 0 sem violação e JSON fora do formato caem na config', () => {
  const vazio = JSON.stringify({ modules: [], summary: { violations: [] } })
  assert.deepEqual(linhas(depcruise(dc('web', { codigo: 1, saida: vazio }))), ['G7 web/.dependency-cruiser.cjs', 'G8 web/.dependency-cruiser.cjs', 'G9 web/.dependency-cruiser.cjs'])
  assert.deepEqual(linhas(depcruise(dc('web', { codigo: 0, saida: '{"modules":[]}' }))).length, 3)
  assert.deepEqual(depcruise(dc('web', { codigo: 0, saida: vazio })), [])
})

test('depcruise: regra fora do mapa não some (todos os IDs da verificação, com aviso)', () => {
  const saida = JSON.stringify({ modules: [{ source: 'src/a.ts' }], summary: { violations: [{ from: 'src/a.ts', to: 'x', rule: { name: 'nova' } }] } })
  const r = depcruise(dc('web', { codigo: 0, saida }))
  assert.deepEqual(linhas(r), ['G7 web/src/a.ts', 'G8 web/src/a.ts', 'G9 web/src/a.ts'])
  assert.match(r[0].detalhe, /fora do mapa/)
})

test('depcruise: configs com tsPreCompilationDeps, toda regra no mapa (nome com o ID) e todo ID nos ids da verificação', () => {
  for (const projeto of ['api', 'web']) {
    const v = VERIFICACOES.find((x) => x.coletor === 'depcruise' && x.projeto === projeto)
    assert.ok(v, `${projeto}: sem verificação do dependency-cruiser`)
    const config = createRequire(import.meta.url)(path.join(RAIZ, v.config))
    assert.equal(config.options.tsPreCompilationDeps, true, `${projeto}: tsPreCompilationDeps`)
    assert.ok(config.forbidden.length > 0)
    for (const regra of config.forbidden) {
      assert.ok(Object.hasOwn(REGRAS_DC, regra.name), `${projeto}: regra ${regra.name} sem ID em regras-depcruise.mjs`)
      const id = REGRAS_DC[regra.name]
      assert.ok(regra.name.toUpperCase().startsWith(`${id}-`), `${regra.name}: o nome não começa pelo ID ${id}`)
      assert.equal(regra.severity, 'error')
    }
    assert.deepEqual([...v.ids].sort(), [...new Set(config.forbidden.map((r) => REGRAS_DC[r.name]))].sort(), v.nome)
  }
})

test('depcruise: G8 de import que não resolve só vale quando o caminho escrito cai em api/', () => {
  const violacao = (from, to) => ({ type: 'dependency', from, to, unresolvedTo: to, dependencyTypes: ['unknown'], rule: { severity: 'error', name: 'g8-web-sem-api' } })
  const saida = JSON.stringify({
    modules: [{ source: 'src/pages/s8.ts' }, { source: 'src/pages/s9.ts' }],
    summary: { violations: [violacao('src/pages/s8.ts', '../api/inexistente'), violacao('src/pages/s9.ts', '../../../api/src/x')] },
  })
  assert.deepEqual(linhas(depcruise(dc('web', { codigo: 0, saida }))), ['G8 web/src/pages/s9.ts'])
})

const configDc = (projeto) => createRequire(import.meta.url)(path.join(RAIZ, projeto, '.dependency-cruiser.cjs'))
const regraDc = (projeto, nome) => configDc(projeto).forbidden.find((r) => r.name === nome)
const casa = (padroes, texto) => [padroes ?? []].flat().some((p) => new RegExp(p).test(texto))

function confere(padroes, sim, nao, rotulo) {
  for (const t of sim) assert.ok(casa(padroes, t), `${rotulo}: deveria casar ${t}`)
  for (const t of nao) assert.ok(!casa(padroes, t), `${rotulo}: não deveria casar ${t}`)
}

test('depcruise: os padrões reais das configs casam o que devem e só isso (âncoras)', () => {
  const g4 = regraDc('api', 'g4-http-sem-prisma-nem-repositorio')
  confere(g4.from.path, ['src/http/x.ts', 'src/http/routes/a.ts'], ['src/https/x.ts', 'test/src/http/x.ts', 'src/services/http/x.ts'], 'G4 from')
  confere(
    g4.to.path,
    ['src/repositories/x.ts', '@prisma/client', '@prisma/client/runtime/library', 'node_modules/@prisma/client/default.d.ts', 'node_modules/.prisma/client/index.d.ts', '.prisma/client'],
    ['src/http/repositories-view.ts', 'src/services/repositories.ts', '@prisma/clientx', 'node_modules/@prisma/client-extra/a.js', 'node_modules/prisma/build/index.js', 'aprisma/client'],
    'G4 to',
  )
  const g6 = regraDc('api', 'g6-servico-sem-http')
  confere(g6.from.path, ['src/services/x.ts'], ['src/services-old/x.ts', 'test/src/services/x.ts'], 'G6 from')
  confere(
    g6.to.path,
    ['src/http/errors.ts', 'express', 'express/lib/router', 'node_modules/express/index.js', 'node_modules/@types/express/index.d.ts', 'express-serve-static-core', 'node_modules/@types/express-serve-static-core/index.d.ts', 'multer', 'node_modules/@types/multer/index.d.ts'],
    ['src/services/http-utils.ts', 'src/httpx/a.ts', 'express-validator', 'node_modules/express-validator/a.js', 'multer-s3', 'node_modules/@types/expressjs/a.d.ts', 'src/utils/express/a.ts'],
    'G6 to',
  )
  for (const projeto of ['api', 'web']) {
    confere(
      regraDc(projeto, 'g7-openai-so-em-integrations').to.path,
      ['openai', 'openai/resources', 'node_modules/openai/index.d.ts', 'node_modules/@types/openai/index.d.ts'],
      ['openai-foo', '@openai/agents', 'node_modules/openai-foo/a.js', 'node_modules/@openai/agents/a.js', 'src/openai.ts'],
      `G7 ${projeto}`,
    )
  }
  confere(regraDc('api', 'g7-openai-so-em-integrations').from.pathNot, ['src/integrations/ai-client.ts'], ['src/integrations-old/a.ts', 'src/services/integrations/a.ts'], 'G7 exceção')
  confere(regraDc('web', 'g8-web-sem-api').to.path, ['../api/src/domain/ticket.ts', '../../api/src/x', '../api'], ['src/api/client.ts', '../apix/a.ts', '../web/api/a.ts', 'api/src/x'], 'G8 to')
  for (const projeto of ['api', 'web']) confere(regraDc(projeto, 'g9-sem-ciclo').from.path, ['src/a.ts'], ['test/src/a.ts', 'srcx/a.ts'], `G9 ${projeto}`)
})

// --- executor e lista de verificações

test('executor: bloco final sem repetição, em ordem de bytes, e resumo por ID', () => {
  const r = [
    { id: 'G2', arquivo: 'web/src/b.ts' },
    { id: 'G10', arquivo: 'api/package.json left-pad' },
    { id: 'G2', arquivo: 'api/src/a.ts' },
    { id: 'G2', arquivo: 'api/src/a.ts' },
    { id: 'G1', arquivo: 'api/src/Z.ts' },
  ]
  const l = consolidar(r)
  assert.deepEqual(l, ['G1 api/src/Z.ts', 'G10 api/package.json left-pad', 'G2 api/src/a.ts', 'G2 web/src/b.ts'])
  assert.equal(resumo(l), 'G1: 1, G10: 1, G2: 2')
})

test('verificações: campos completos, coletor existente, nomes únicos; --rapido = tipos e lint', () => {
  const nomes = new Set()
  for (const v of VERIFICACOES) {
    for (const campo of ['nome', 'projeto', 'coletor', 'config']) assert.equal(typeof v[campo], 'string', `${v.nome}: ${campo}`)
    assert.ok(Array.isArray(v.ids) && v.ids.length > 0 && Array.isArray(v.comando), v.nome)
    if (v.cobre) assert.ok(Array.isArray(v.extensoes) && v.extensoes.length > 0, `${v.nome}: cobre sem extensoes`)
    assert.ok(fs.existsSync(path.join(AQUI, `${v.coletor}.mjs`)), `${v.nome}: coletor ${v.coletor}`)
    assert.ok(fs.existsSync(path.join(RAIZ, v.config)), `${v.nome}: config ${v.config}`)
    assert.ok(!nomes.has(v.nome), `nome repetido: ${v.nome}`)
    nomes.add(v.nome)
  }
  const rapidas = VERIFICACOES.filter((v) => v.rapido).map((v) => v.coletor)
  assert.deepEqual([...new Set(rapidas)].sort(), ['eslint', 'tsc'])
})

function pastaTemporaria(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gates-teste-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('guarda: lista por extensão sem diferenciar maiúsculas, respeita .gitignore e separa link quebrado', (t) => {
  const dir = pastaTemporaria(t)
  execFileSync('git', ['init', '-q', dir])
  fs.mkdirSync(path.join(dir, 'src/.oculto'), { recursive: true })
  for (const f of ['src/a.ts', 'src/B.TS', 'src/c.jsx', 'src/d.md', 'src/.oculto/e.d.mts', 'src/ignorado.ts']) fs.writeFileSync(path.join(dir, f), '')
  fs.writeFileSync(path.join(dir, '.gitignore'), 'src/ignorado.ts\n')
  fs.symlinkSync('nao-existe.ts', path.join(dir, 'src/ligacao.ts'))
  const tipos = listarFontes(dir, ['src'], ['ts', 'tsx', 'mts', 'cts'])
  assert.deepEqual(tipos.fontes, ['src/.oculto/e.d.mts', 'src/B.TS', 'src/a.ts'])
  assert.deepEqual(tipos.quebrados, ['src/ligacao.ts'])
  assert.deepEqual(listarFontes(dir, ['src'], ['ts', 'jsx']).fontes, ['src/B.TS', 'src/a.ts', 'src/c.jsx'])
  assert.deepEqual(listarFontes(dir, undefined, []), { fontes: undefined, quebrados: [] })
})

test('executor: comando que passa do prazo é encerrado com o grupo e vira violação por ID', async (t) => {
  const dir = pastaTemporaria(t)
  const pidNeto = path.join(dir, 'neto.pid')
  const v = { nome: 'dorme', projeto: '.', ids: ['G1', 'G2'], coletor: 'tsc', config: 'api/tsconfig.json', prazo: 1, comando: ['sh', '-c', `sleep 60 & echo $! > '${pidNeto}'; wait`] }
  const inicio = Date.now()
  const ex = await rodar(v, dir, dir)
  assert.ok(ex.prazoEsgotado)
  assert.ok(Date.now() - inicio < 10000)
  const neto = Number(fs.readFileSync(pidNeto, 'utf8'))
  await new Promise((r) => setTimeout(r, 200))
  assert.throws(() => process.kill(neto, 0), 'o neto (sleep) deveria ter morrido com o grupo')
  const r = await coletarUma(v, dir, ex)
  assert.deepEqual(linhas(r), ['G1 api/tsconfig.json', 'G2 api/tsconfig.json'])
  assert.match(r[0].detalhe, /prazo esgotado \(1 s\)/)
})

test('executor: coletor que quebra ou devolve fora do contrato vira violação por ID', async () => {
  const v = { nome: 'x', projeto: '.', ids: ['G3'], coletor: 'falso', config: 'api/vitest.config.mts', comando: [] }
  const ex = { codigo: 0, log: '/nao/existe.log', json: '/nao/existe.json', prazoEsgotado: false }
  const quebra = await coletarUma(v, RAIZ, ex, async () => ({ coletar: () => { throw new Error('bum') } }))
  assert.deepEqual(linhas(quebra), ['G3 api/vitest.config.mts'])
  assert.match(quebra[0].detalhe, /quebrou: bum/)
  for (const devolve of ['texto', [{ id: 'G3' }], null]) {
    const r = await coletarUma(v, RAIZ, ex, async () => ({ coletar: () => devolve }))
    assert.deepEqual(linhas(r), ['G3 api/vitest.config.mts'])
    assert.match(r[0].detalhe, /fora do contrato/)
  }
})

test('executor: erro interno sai com código 3 e diz que o resultado não vale', (t) => {
  const dir = pastaTemporaria(t)
  fs.writeFileSync(path.join(dir, 'arquivo'), '')
  const r = spawnSync(process.execPath, [path.join(AQUI, 'executar.mjs'), '--raiz', RAIZ, '--saidas', path.join(dir, 'arquivo', 'sub')], { encoding: 'utf8' })
  assert.equal(r.status, 3)
  assert.match(r.stderr, /erro interno do executor: .*ENOTDIR/)
  assert.doesNotMatch(r.stdout, /==> violações/)
})
