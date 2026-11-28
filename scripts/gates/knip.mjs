// Coletor do knip (`--reporter json`, stdout gravado no arquivo da saída), gate G10. A saída traz
// `issues`: um item por arquivo, com uma lista por categoria de problema.
//   arquivo sem uso                           -> G10 <arquivo>
//   export, tipo, enum, membro, duplicado     -> G10 <arquivo que exporta>
//   dependência sem uso (dependencies,
//   devDependencies)                          -> G10 <projeto>/package.json <nome>
//   qualquer entrada de peerDependencies,
//   optionalDependencies, bundledDependencies -> G10 <projeto>/package.json <nome> (lido do
//                                                package.json pelo coletor: o knip não acusa)
//   pacote usado e não declarado (unlisted),
//   import que não resolve (unresolved)       -> G10 <arquivo que importa>
//   binário não declarado (binaries)          -> G10 <projeto>/package.json <binário> (quando o
//                                                uso está num script npm) ou o arquivo que o usa
// Todo problema apontado no package.json leva o nome junto, na mesma linha. Categoria que o mapa
// não conhece não some: vira G10 no arquivo, com aviso.
import fs from 'node:fs'
import path from 'node:path'
import { daRaiz, lerJson, limpar, naoExecutou } from './comum.mjs'

// Categorias que o knip 6 produz para estes projetos (aplicações TypeScript, sem catálogo de
// pnpm, sem workspace). Outra categoria cai no caminho "fora do mapa", que também vira G10.
const CATEGORIAS = {
  files: 'arquivo sem uso (nenhum ponto de entrada chega a ele)',
  exports: 'export sem uso',
  types: 'tipo exportado sem uso',
  enumMembers: 'membro de enum sem uso',
  namespaceMembers: 'membro de namespace sem uso',
  duplicates: 'export duplicado (o mesmo valor exportado com mais de um nome)',
  dependencies: 'dependência sem uso (dependencies)',
  devDependencies: 'dependência sem uso (devDependencies)',
  unlisted: 'pacote usado e não declarado no package.json',
  binaries: 'binário usado de pacote não declarado no package.json',
  unresolved: 'import que não resolve',
}

// Campos do package.json que o knip não acusa e que uma aplicação privada não usa: toda entrada
// deles é violação.
const CAMPOS_PROIBIDOS = ['peerDependencies', 'optionalDependencies', 'bundledDependencies', 'bundleDependencies']

function camposProibidos(entrada, id) {
  let pkg
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(entrada.raiz, entrada.projeto, 'package.json'), 'utf8'))
  } catch {
    return [] // sem package.json legível o próprio knip falha e a verificação acusa
  }
  const arquivo = `${entrada.projeto}/package.json`
  const registros = []
  for (const campo of CAMPOS_PROIBIDOS) {
    const valor = pkg?.[campo]
    if (valor == null || valor === false) continue
    const nomes = Array.isArray(valor) ? valor : typeof valor === 'object' ? Object.keys(valor) : [`(${campo}: ${valor})`]
    const detalhe = `dependência declarada em ${campo}: aplicações declaram em dependencies ou devDependencies`
    for (const nome of nomes) registros.push({ id, arquivo: `${arquivo} ${nome}`, detalhe })
  }
  return registros
}

// Campos de um item que não são lista de problemas.
const NAO_CATEGORIA = new Set(['file', 'owners'])

function nomeDoItem(item) {
  if (Array.isArray(item)) return item.map(nomeDoItem).join(', ')
  if (item && typeof item === 'object') {
    const pai = item.parentSymbol ?? item.namespace
    return pai ? `${pai}.${item.name}` : String(item.name ?? '')
  }
  return String(item ?? '')
}

function posicao(item) {
  const i = Array.isArray(item) ? item[0] : item
  return i && typeof i === 'object' && i.line != null ? `${i.line}:${i.col ?? 0} ` : ''
}

export function coletar(entrada) {
  const [id] = entrada.ids
  // Independe do knip: sai mesmo quando ele não executa.
  return [...camposProibidos(entrada, id), ...coletarSaida(entrada, id)]
}

function coletarSaida(entrada, id) {
  const json = lerJson(entrada.saida)
  if (json.erro) return naoExecutou(entrada, `knip não executou: ${json.erro}`)
  const r = json.valor
  if (!r || !Array.isArray(r.issues)) return naoExecutou(entrada, 'knip: saída JSON fora do formato esperado')

  const registros = []
  for (const problema of r.issues) {
    if (!problema || typeof problema.file !== 'string') continue
    const arquivo = daRaiz(entrada.raiz, entrada.projeto, problema.file)
    const ePackageJson = path.posix.basename(arquivo) === 'package.json'
    for (const [categoria, itens] of Object.entries(problema)) {
      if (NAO_CATEGORIA.has(categoria) || !Array.isArray(itens)) continue
      const conhecida = Object.hasOwn(CATEGORIAS, categoria)
      const descricao = conhecida ? CATEGORIAS[categoria] : `${categoria} [categoria fora do mapa de scripts/gates/knip.mjs]`
      for (const item of itens) {
        const nome = nomeDoItem(item)
        if (categoria === 'files') {
          registros.push({ id, arquivo, detalhe: limpar(descricao) })
          continue
        }
        // No package.json, o nome (dependência, binário) vai na mesma linha do arquivo.
        const alvo = ePackageJson && nome ? `${arquivo} ${nome}` : arquivo
        registros.push({ id, arquivo: alvo, detalhe: limpar(`${posicao(item)}${descricao}: ${nome}`) })
      }
    }
  }

  // 0 = sem problema, 1 = há problema; qualquer outro código (2: config inválida, erro) é quebra.
  if (entrada.codigo !== 0 && (entrada.codigo !== 1 || registros.length === 0)) {
    registros.push(...naoExecutou(entrada, 'knip terminou com erro de execução'))
  }
  return registros
}
