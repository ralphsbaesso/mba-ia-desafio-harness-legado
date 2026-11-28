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
import { coletar as knip } from './knip.mjs'
import { coletar as coletorOrfaos } from './orfaos.mjs'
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

// --- dependency-cruiser (G4, G6, G7, G8, G9 e R5; os padrões da R5 estão em regras-proprias.test.mjs)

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
  assert.deepEqual(linhas(r), ['G4 api/.dependency-cruiser.cjs', 'G6 api/.dependency-cruiser.cjs', 'G7 api/.dependency-cruiser.cjs', 'G9 api/.dependency-cruiser.cjs', 'R5 api/.dependency-cruiser.cjs'])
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

// --- knip (G10)

const morto = (projeto, extra) => {
  const v = VERIFICACOES.find((x) => x.coletor === 'knip' && x.projeto === projeto)
  return entrada({ projeto, ids: v.ids, config: v.config, ...extra })
}

test('knip: arquivo, export, tipo, enum, default, não declarado e import quebrado viram G10 no arquivo; dependência e binário, no package.json com o nome', () => {
  // Saída real do knip 6.45.1 num projeto mínimo (dependências declaradas e não instaladas).
  const r = knip(morto('api', { codigo: 1, saida: fixture('knip-api.json') }))
  assert.deepEqual(linhas(r), [
    'G10 api/package.json @escopo/pacote',
    'G10 api/package.json cowsay',
    'G10 api/package.json is-even',
    'G10 api/package.json left-pad',
    'G10 api/src/main.ts',
    'G10 api/src/utils/solto.ts',
    'G10 api/src/utils/texto.ts',
  ])
  const detalhes = r.map((x) => `${x.arquivo} | ${x.detalhe}`).join('\n')
  for (const esperado of [
    /solto\.ts \| arquivo sem uso/,
    /texto\.ts \| 5:17 export sem uso: sobra$/m,
    /texto\.ts \| 18:14 export sem uso: valor$/m, // usado só no próprio arquivo (reexportado com outro nome)
    /texto\.ts \| 21:25 export sem uso: default$/m,
    /texto\.ts \| 7:13 tipo exportado sem uso: Sobra$/m,
    /texto\.ts \| 9:18 tipo exportado sem uso: Resto$/m,
    /texto\.ts \| 15:3 membro de enum sem uso: Cor\.Verde$/m,
    /main\.ts \| 3:20 pacote usado e não declarado no package\.json: semver$/m,
    /main\.ts \| 4:22 import que não resolve: \.\/nao-existe$/m,
    /left-pad \| dependência sem uso \(dependencies\): left-pad$/m,
    /is-even \| dependência sem uso \(devDependencies\): is-even$/m,
    /cowsay \| binário usado de pacote não declarado/,
  ]) {
    assert.match(detalhes, esperado)
  }
})

test('knip: no front, os caminhos saem a partir da raiz e o package.json é o do projeto', () => {
  const saida = JSON.stringify({
    issues: [
      { file: 'package.json', dependencies: [{ name: 'is-odd', line: 20, col: 6 }], files: [] },
      { file: 'src/api/client.ts', types: [{ name: 'Sobra', line: 37, col: 13 }] },
      { file: 'src/components/Banner.tsx', files: [{ name: 'src/components/Banner.tsx' }] },
    ],
  })
  assert.deepEqual(linhas(knip(morto('web', { codigo: 1, saida }))), [
    'G10 web/package.json is-odd',
    'G10 web/src/api/client.ts',
    'G10 web/src/components/Banner.tsx',
  ])
})

test('knip: duplicado (lista de listas) e categoria fora do mapa não somem', () => {
  const saida = JSON.stringify({
    issues: [{ file: 'src/a.ts', duplicates: [[{ name: 'dobro', line: 2, col: 10 }, { name: 'default', line: 3, col: 1 }]], novidade: [{ name: 'x' }] }],
  })
  const r = knip(morto('api', { codigo: 1, saida }))
  assert.deepEqual(linhas(r), ['G10 api/src/a.ts'])
  assert.match(r[0].detalhe, /^2:10 export duplicado .*: dobro, default$/)
  assert.match(r[1].detalhe, /novidade \[categoria fora do mapa/)
})

test('knip: sem o binário, com JSON truncado ou vazio, ou com config inválida (código 2), vira G10 na config', () => {
  for (const caso of [
    { codigo: 127, saida: '', log: 'sh: 1: knip: not found\n' },
    { codigo: 127, saida: null, log: 'sh: 1: knip: not found\n' },
    { codigo: 1, saida: fixture('knip-api.json').slice(0, 300) },
    { codigo: 2, saida: '', log: 'ERROR: Invalid input (unrecognized_keys: opcaoInventada)\n' },
    { codigo: 0, saida: '{"files":[]}' },
  ]) {
    const r = knip(morto('api', caso))
    assert.deepEqual(linhas(r), ['G10 api/knip.jsonc'], JSON.stringify(caso).slice(0, 80))
  }
  const r = knip(morto('web', { codigo: 127, saida: '', log: 'sh: 1: knip: not found\n' }))
  assert.match(r[0].detalhe, /knip não executou: saída JSON inválida .*código 127.*knip: not found/)
})

test('knip: código 1 sem problema reconhecido e código 2 com problemas acusam a quebra; tudo limpo não gera registro', () => {
  assert.deepEqual(linhas(knip(morto('api', { codigo: 1, saida: '{"issues":[]}' }))), ['G10 api/knip.jsonc'])
  const comProblema = JSON.stringify({ issues: [{ file: 'src/a.ts', files: [{ name: 'src/a.ts' }] }] })
  assert.deepEqual(linhas(knip(morto('api', { codigo: 2, saida: comProblema }))), ['G10 api/knip.jsonc', 'G10 api/src/a.ts'])
  assert.deepEqual(knip(morto('api', { codigo: 0, saida: '{"issues":[]}' })), [])
})

// knip.jsonc: comentários de linha inteira (o formato usado nas configs).
const configKnip = (projeto) =>
  JSON.parse(
    fs
      .readFileSync(path.join(RAIZ, projeto, 'knip.jsonc'), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*\/\//.test(l))
      .join('\n'),
  )

test('knip: configs com as entradas da spec, sem ignore de src/, sem esconder export e sem exceção de dependência', () => {
  const entradas = {
    api: ['src/main.ts', 'src/jobs/triage-worker.ts', 'prisma/seed.ts', 'src/**/*.test.ts', 'test/integration/**/*.test.ts'],
    web: ['index.html', 'src/main.tsx'],
  }
  const plugins = { api: ['vitest', ['vitest.config.mts', 'vitest.integration.config.mts']], web: ['vite', ['vite.config.ts']] }
  for (const projeto of ['api', 'web']) {
    const c = configKnip(projeto)
    const v = VERIFICACOES.find((x) => x.coletor === 'knip' && x.projeto === projeto)
    assert.ok(v && !v.rapido, `${projeto}: verificação do knip fora do --rapido`)
    assert.equal(v.config, `${projeto}/knip.jsonc`)
    assert.deepEqual(c.entry, entradas[projeto], projeto)
    const [plugin, configs] = plugins[projeto]
    assert.deepEqual(c[plugin].config, configs, `${projeto}: configs de ${plugin}`)
    if (projeto === 'api') assert.deepEqual(c.vitest.entry, [], 'api: sem as entradas padrão do plugin do vitest (__mocks__)')
    assert.equal(c.ignoreExportsUsedInFile, false, projeto)
    assert.equal(c.includeEntryExports, true, projeto)
    // Lista branca: qualquer chave nova (include, tags, maxIssues, ignore*, rules...) quebra aqui.
    assert.deepEqual(Object.keys(c).sort(), ['$schema', 'entry', 'ignoreExportsUsedInFile', 'includeEntryExports', plugin].sort(), `${projeto}: chaves do knip.jsonc`)
    assert.deepEqual(Object.keys(c[plugin]).sort(), (projeto === 'api' ? ['config', 'entry'] : ['config']), `${projeto}: chaves de ${plugin}`)
    // O knip mescla a chave "knip" do package.json com o arquivo; e só o knip.jsonc é configuração.
    const pkg = JSON.parse(fs.readFileSync(path.join(RAIZ, projeto, 'package.json'), 'utf8'))
    assert.ok(!Object.hasOwn(pkg, 'knip'), `${projeto}: package.json não pode ter a chave knip`)
    assert.equal(pkg.scripts.knip, 'knip --config knip.jsonc', `${projeto}: script npm knip`)
    assert.ok(pkg.devDependencies.knip, `${projeto}: knip em devDependencies`)
    const outras = fs.readdirSync(path.join(RAIZ, projeto)).filter((f) => /^\.?knip(\.config)?\.[a-z]+$/i.test(f) && f !== 'knip.jsonc')
    assert.deepEqual(outras, [], `${projeto}: outra configuração do knip`)
  }
})

test('knip: a API não tem benchmark (o padrão do vitest faria todo *.bench.ts virar ponto de entrada)', async () => {
  for (const arquivo of ['vitest.config.mts', 'vitest.integration.config.mts']) {
    const texto = fs.readFileSync(path.join(RAIZ, 'api', arquivo), 'utf8')
    assert.match(texto, /benchmark: \{ include: \[\] \}/, arquivo)
  }
})

function projetoComPkg(t, pkg) {
  const dir = pastaTemporaria(t)
  fs.mkdirSync(path.join(dir, 'api'))
  fs.writeFileSync(path.join(dir, 'api', 'package.json'), JSON.stringify(pkg))
  return dir
}

test('knip: peerDependencies, optionalDependencies e bundledDependencies acusados pelo coletor, mesmo sem o knip rodar', (t) => {
  const raiz = projetoComPkg(t, {
    dependencies: { express: '1' },
    peerDependencies: { 'zz-peer': '1.0.0', '@escopo/par': '1' },
    optionalDependencies: { 'zz-opcional': '1.0.0' },
    bundledDependencies: ['zz-embutido'],
    bundleDependencies: true,
  })
  const limpo = knip(morto('api', { raiz, codigo: 0, saida: '{"issues":[]}' }))
  assert.deepEqual(linhas(limpo), [
    'G10 api/package.json (bundleDependencies: true)',
    'G10 api/package.json @escopo/par',
    'G10 api/package.json zz-embutido',
    'G10 api/package.json zz-opcional',
    'G10 api/package.json zz-peer',
  ])
  assert.match(limpo.find((x) => /zz-peer/.test(x.arquivo)).detalhe, /^dependência declarada em peerDependencies: aplicações declaram em dependencies ou devDependencies$/)
  const semKnip = knip(morto('api', { raiz, codigo: 127, saida: '', log: 'sh: 1: knip: not found' }))
  assert.ok(linhas(semKnip).includes('G10 api/package.json zz-peer'))
  assert.ok(linhas(semKnip).includes('G10 api/knip.jsonc'))
  // código 1 só com os campos proibidos (o knip não achou nada) é quebra do knip
  assert.ok(linhas(knip(morto('api', { raiz, codigo: 1, saida: '{"issues":[]}' }))).includes('G10 api/knip.jsonc'))
  const normal = projetoComPkg(t, { dependencies: { express: '1' }, devDependencies: { vitest: '1' }, bundleDependencies: false })
  assert.deepEqual(knip(morto('api', { raiz: normal, codigo: 0, saida: '{"issues":[]}' })), [])
})

// --- arquivo sem uso que não é código (G10)

const orfaos = (projeto, extra) => {
  const v = VERIFICACOES.find((x) => x.coletor === 'orfaos' && x.projeto === projeto)
  return entrada({ projeto, ids: v.ids, config: v.config, ...extra })
}

test('órfãos: .css, .json e arquivo sem extensão não importados viram G10; importados e código (do knip), não', () => {
  // Trecho real da saída do dependency-cruiser do front (modules).
  const saida = JSON.stringify({ modules: [{ source: 'src/main.tsx' }, { source: 'src/styles.css' }, { source: 'src/dados/lista.json' }, { source: 'node_modules/react/index.js' }] })
  const fontes = ['web/src/LEIAME', 'web/src/dados/lista.json', 'web/src/main.tsx', 'web/src/solto.ts', 'web/src/styles.css', 'web/src/utils/zz.css', 'web/src/zz-f.json', 'web/src/ZZ.TS']
  const r = coletorOrfaos(orfaos('web', { saida, fontes }))
  assert.deepEqual(linhas(r), ['G10 web/src/LEIAME', 'G10 web/src/ZZ.TS', 'G10 web/src/utils/zz.css', 'G10 web/src/zz-f.json'])
  assert.match(r[0].detalhe, /não é código e nenhum arquivo do projeto o importa/)
})

test('órfãos: sem JSON, JSON fora do formato ou sem a lista de arquivos vira G10 na config do dependency-cruiser', () => {
  for (const caso of [{ saida: null, codigo: 127 }, { saida: '{"mod' }, { saida: '{}' }, { saida: '{"modules":[]}', fontes: null }]) {
    assert.deepEqual(linhas(coletorOrfaos(orfaos('api', caso))), ['G10 api/.dependency-cruiser.cjs'], JSON.stringify(caso))
  }
})

test('órfãos: verificações cobrem api/src e web/src com todas as extensões, fora do --rapido', () => {
  for (const projeto of ['api', 'web']) {
    const v = VERIFICACOES.find((x) => x.coletor === 'orfaos' && x.projeto === projeto)
    assert.ok(v && !v.rapido, projeto)
    assert.deepEqual(v.cobre, [`${projeto}/src`])
    assert.deepEqual(v.extensoes, ['*'])
  }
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
  assert.deepEqual(listarFontes(dir, ['src'], ['*']).fontes, ['src/.oculto/e.d.mts', 'src/B.TS', 'src/a.ts', 'src/c.jsx', 'src/d.md'])
})

test('guarda: ignora GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE herdados (ex.: hook de outro repositório)', (t) => {
  const dir = pastaTemporaria(t)
  const outro = pastaTemporaria(t)
  for (const d of [dir, outro]) execFileSync('git', ['init', '-q', d])
  fs.mkdirSync(path.join(dir, 'src'))
  fs.writeFileSync(path.join(dir, 'src/a.ts'), '')
  const nomes = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']
  const antes = Object.fromEntries(nomes.map((k) => [k, process.env[k]]))
  t.after(() => {
    for (const [k, v] of Object.entries(antes)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })
  process.env.GIT_DIR = path.join(outro, '.git')
  process.env.GIT_WORK_TREE = outro
  process.env.GIT_INDEX_FILE = path.join(outro, '.git/index')
  assert.deepEqual(listarFontes(dir, ['src'], ['ts']).fontes, ['src/a.ts'])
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

test('executor: aviso do coletor (entrada.avisar) vai para a lista de avisos e não vira violação', async () => {
  const v = { nome: 'x', projeto: '.', ids: ['R7'], coletor: 'falso', config: 'scripts/gates/incidentes.mjs', comando: [] }
  const ex = { codigo: 0, log: '/nao/existe.log', json: '/nao/existe.json', prazoEsgotado: false }
  const avisos = []
  const coletor = async () => ({ coletar: (entrada) => (entrada.avisar('R7 docs/incidentes.md  clone\n raso'), []) })
  assert.deepEqual(await coletarUma(v, RAIZ, ex, coletor, 1000, avisos), [])
  assert.deepEqual(avisos, ['R7 docs/incidentes.md clone raso'])
})

test('executor: coletor que nunca responde vira violação por ID e não impede as outras verificações', async () => {
  const pendurado = { nome: 'p', projeto: '.', ids: ['R3', 'R4'], coletor: 'pendurado', config: 'scripts/gates/supressao.mjs', comando: [] }
  const normal = { nome: 'n', projeto: '.', ids: ['G3'], coletor: 'normal', config: 'api/vitest.config.mts', comando: [] }
  const ex = { codigo: 0, log: '/nao/existe.log', json: '/nao/existe.json', prazoEsgotado: false }
  const inicio = Date.now()
  const [a, b] = await Promise.all([
    coletarUma(pendurado, RAIZ, ex, () => new Promise(() => {}), 50),
    coletarUma(normal, RAIZ, ex, async () => ({ coletar: () => [{ id: 'G3', arquivo: 'api/src/a.test.ts', detalhe: 'x' }] }), 50),
  ])
  assert.ok(Date.now() - inicio < 5000)
  assert.deepEqual(linhas(a), ['R3 scripts/gates/supressao.mjs', 'R4 scripts/gates/supressao.mjs'])
  assert.match(a[0].detalhe, /não respondeu em 0\.05 s/)
  assert.deepEqual(linhas(b), ['G3 api/src/a.test.ts'])
})

test('executor: erro interno sai com código 3 e diz que o resultado não vale', (t) => {
  const dir = pastaTemporaria(t)
  fs.writeFileSync(path.join(dir, 'arquivo'), '')
  const r = spawnSync(process.execPath, [path.join(AQUI, 'executar.mjs'), '--raiz', RAIZ, '--saidas', path.join(dir, 'arquivo', 'sub')], { encoding: 'utf8' })
  assert.equal(r.status, 3)
  assert.match(r.stderr, /erro interno do executor: .*ENOTDIR/)
  assert.doesNotMatch(r.stdout, /==> violações/)
})

// Um `node` falso à frente do PATH: Node 18 (responde a -v, recusa o -e da conferência) e shim do
// asdf sem a versão instalada (falha já no -v). gates.sh tem de recusar antes de npm ci e coletores.
for (const [caso, corpo, esperado] of [
  ['Node de outra versão major', 'case "$1" in -v) echo v18.19.1 ;; *) exit 1 ;; esac', /Node\.js >= 22 é necessário; `node -v` respondeu: v18\.19\.1/],
  ['shim do asdf sem a versão', 'echo "No preset version installed for command node" >&2; exit 126', /o node do PATH não executa; `node -v` respondeu: No preset version installed[\s\S]*asdf install nodejs/],
]) {
  test(`gates.sh: ${caso} sai com código 4, sem instalar nem verificar nada`, (t) => {
    const dir = pastaTemporaria(t)
    fs.writeFileSync(path.join(dir, 'node'), `#!/bin/sh\n${corpo}\n`, { mode: 0o755 })
    const r = spawnSync('bash', [path.join(RAIZ, 'scripts', 'gates.sh')], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:/usr/bin:/bin` },
    })
    assert.equal(r.status, 4)
    assert.match(r.stderr, esperado)
    assert.match(r.stderr, /Nenhuma verificação rodou \(código 4\)/)
    assert.doesNotMatch(r.stdout, /==> dependências|==> gates|==> violações/)
  })
}
