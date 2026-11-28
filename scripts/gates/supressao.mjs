// R3 (spec 09): nenhum comentário de supressão em api/src e web/src. Verificador e coletor no mesmo
// módulo. Não depende do lint (a própria diretiva desligaria a regra naquele arquivo): é busca no
// texto, sobre os arquivos de `git ls-files --cached --others --exclude-standard` (rastreados e novos
// ainda não adicionados, respeitando o .gitignore), o mesmo critério da guarda de cobertura.
//
// Decisões de alcance:
// - Busca no texto inteiro do arquivo, não só nos comentários, e em todo arquivo das pastas (não só
//   código): é o mesmo critério do `git grep` que o enunciado usa para conferir a entrega, e assim
//   nenhuma forma escapa (comentário de linha ou de bloco, JSX, template literal, arquivo .css).
//   Consequência aceita: a palavra numa string comum dentro de api/src ou web/src também é acusada
//   (o código da aplicação não tem motivo para escrevê-la; os testes deste verificador ficam em
//   scripts/gates/, fora da busca).
// - Sem diferenciar maiúsculas: o TypeScript aceita `@TS-NOCHECK`.
// - `eslint-disable` cobre `eslint-disable-line` e `eslint-disable-next-line`. Os outros comentários
//   de configuração do ESLint (`/* eslint regra: off */`) já são inócuos por `noInlineConfig` e saem
//   como G2.
//
// CLI (chamada por verificacoes.mjs): node scripts/gates/supressao.mjs --raiz <raiz> --saida <json>
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { lerJson, limpar, listarFontes, naoExecutou } from './comum.mjs'

export const PASTAS = ['api/src', 'web/src']
const DIRETIVA = /eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck/gi

// Achados { arquivo, linha, coluna, diretiva } (ou { arquivo, erro } se ilegível) nos arquivos das
// pastas, em ordem. Falha do git ls-files é erro do verificador inteiro.
export function verificar(raiz, pastas = PASTAS) {
  const { fontes } = listarFontes(raiz, pastas, ['*'])
  if (fontes === null) throw new Error('git ls-files falhou')
  const achados = []
  for (const arquivo of fontes) {
    let texto
    try {
      texto = fs.readFileSync(path.join(raiz, arquivo), 'utf8')
    } catch (e) {
      // Ilegível (permissão, link para arquivo ilegível): o próprio arquivo é o achado; os outros
      // continuam sendo verificados.
      achados.push({ arquivo, linha: 0, coluna: 0, erro: e.message })
      continue
    }
    for (const m of texto.matchAll(DIRETIVA)) {
      const antes = texto.slice(0, m.index)
      const linha = antes.split('\n').length
      const coluna = m.index - antes.lastIndexOf('\n')
      achados.push({ arquivo, linha, coluna, diretiva: m[0] })
    }
  }
  return { arquivos: fontes.length, achados }
}

export function coletar(entrada) {
  const json = lerJson(entrada.saida)
  if (entrada.codigo !== 0 || json.erro || !Array.isArray(json.valor?.achados)) {
    return naoExecutou(entrada, `verificador de supressão não executou${json.erro ? `: ${json.erro}` : ''}`)
  }
  const [id] = entrada.ids
  return json.valor.achados.map((a) => ({
    id,
    arquivo: a.arquivo,
    detalhe: limpar(
      a.erro !== undefined
        ? `ilegível: ${a.erro} (não dá para conferir se tem supressão)`
        : `${a.linha}:${a.coluna} diretiva de supressão \`${a.diretiva}\`: corrija a violação em vez de silenciá-la`,
    ),
  }))
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { values: a } = parseArgs({ options: { raiz: { type: 'string', default: '.' }, saida: { type: 'string' } } })
  try {
    const r = verificar(path.resolve(a.raiz))
    const texto = JSON.stringify(r, null, 1)
    if (!a.saida) console.log(texto)
    else {
      fs.writeFileSync(a.saida, texto)
      console.log(`supressão: ${r.arquivos} arquivo(s) de ${PASTAS.join(' e ')} lidos, ${r.achados.length} diretiva(s)`)
    }
  } catch (e) {
    console.error(`supressão: ${e.message}`)
    process.exitCode = 1
  }
}
