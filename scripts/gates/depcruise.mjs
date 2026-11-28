// Coletor do dependency-cruiser (`--output-type json --output-to`), gates G4, G6, G7, G8, G9 e R5.
// Cada violação vira `<ID> <arquivo que contém o import>`, com o ID do mapa em regras-depcruise.mjs;
// numa violação de ciclo, todos os arquivos do ciclo saem. A lista `modules` da saída é o que a
// guarda de cobertura compara com os arquivos de src/.
import path from 'node:path'
import { daRaiz, foraDaAnalise, lerJson, limpar, naoExecutou } from './comum.mjs'
import { REGRAS } from './regras-depcruise.mjs'

const nomeNoCiclo = (c) => (typeof c === 'string' ? c : c?.name)

// G8 com import que não resolve: a regra casa o texto escrito (`../api/...`), que também casaria
// `web/src/pages/x.ts` -> `../api/y` (= web/src/api/y, do próprio front). Aqui o caminho escrito é
// resolvido a partir da pasta de quem importa: só é G8 se cair em api/ (fora do projeto). Import
// quebrado dentro do front fica com o G1 do tsc.
function g8Falso(entrada, v) {
  const naoResolvido = (v.dependencyTypes ?? []).includes('unknown')
  if (!naoResolvido || !String(v.to ?? '').startsWith('.')) return false
  const alvo = daRaiz(entrada.raiz, entrada.projeto, path.join(path.dirname(v.from), v.to))
  return !alvo.startsWith('api/')
}

export function coletar(entrada) {
  const json = lerJson(entrada.saida)
  if (json.erro) return naoExecutou(entrada, `dependency-cruiser não executou: ${json.erro}`)
  const r = json.valor
  if (!r || !Array.isArray(r.modules) || !Array.isArray(r.summary?.violations)) {
    return naoExecutou(entrada, 'dependency-cruiser: saída JSON fora do formato esperado')
  }

  const registros = []
  for (const v of r.summary.violations) {
    const regra = v.rule?.name ?? 'sem-regra'
    // Regra fora do mapa não some: vale por todos os IDs da verificação, com aviso.
    const conhecida = Object.hasOwn(REGRAS, regra)
    const ids = conhecida ? [REGRAS[regra]] : entrada.ids
    if (conhecida && REGRAS[regra] === 'G8' && g8Falso(entrada, v)) continue
    const ciclo = (v.cycle ?? []).map(nomeNoCiclo).filter(Boolean)
    const arquivos = new Set([v.from, ...ciclo].filter(Boolean).map((f) => daRaiz(entrada.raiz, entrada.projeto, f)))
    const destino = ciclo.length > 0 ? `ciclo ${[v.from, ...ciclo].join(' -> ')}` : `importa ${v.to}`
    const aviso = conhecida ? '' : ' [regra fora do mapa scripts/gates/regras-depcruise.mjs]'
    const detalhe = limpar(`${regra}: ${v.from} ${destino}${aviso}`)
    for (const arquivo of arquivos) for (const id of ids) registros.push({ id, arquivo, detalhe })
  }

  // A saída em arquivo não muda o código de saída com violação; código != 0 sem nenhuma violação
  // reconhecida é quebra da ferramenta.
  if (entrada.codigo !== 0 && registros.length === 0) {
    registros.push(...naoExecutou(entrada, 'dependency-cruiser terminou com erro de execução'))
  }
  const analisados = r.modules.map((m) => daRaiz(entrada.raiz, entrada.projeto, m.source))
  for (const id of entrada.ids) registros.push(...foraDaAnalise(entrada, analisados, id, 'análise de dependências'))
  return registros
}
