// Coletor de arquivo sem uso que não é código (G10, spec 08). O knip só analisa .js/.mjs/.cjs/.jsx/
// .ts/.mts/.cts/.tsx; um .css, .json, .svg ou qualquer outro arquivo de src/ que ninguém importa
// passaria. A verificação roda o dependency-cruiser (`--output-type json`), cuja lista `modules`
// traz todo arquivo alcançado por import, de qualquer extensão (ex.: web/src/styles.css, importado
// por main.tsx). Todo arquivo de `fontes` (as pastas `cobre`, extensões '*') fora das extensões do
// knip e fora dessa lista vira `G10 <arquivo>`.
import { daRaiz, lerJson, naoExecutou } from './comum.mjs'

// O que o knip analisa (constants.js DEFAULT_EXTENSIONS, com diferença de maiúsculas). `p.TS` fica
// fora: o knip não o lê, então ele cai aqui (e no G1/G2 da guarda de cobertura).
const DO_KNIP = /\.(js|mjs|cjs|jsx|ts|tsx|mts|cts)$/

export function coletar(entrada) {
  const [id] = entrada.ids
  const json = lerJson(entrada.saida)
  if (json.erro) return naoExecutou(entrada, `dependency-cruiser não executou: ${json.erro}`)
  const r = json.valor
  if (!r || !Array.isArray(r.modules)) return naoExecutou(entrada, 'dependency-cruiser: saída JSON fora do formato esperado')
  if (entrada.fontes == null) {
    return [{ id, arquivo: entrada.config, detalhe: 'sem a lista de arquivos de src/ (git ls-files falhou)' }]
  }
  const importados = new Set(r.modules.map((m) => daRaiz(entrada.raiz, entrada.projeto, m.source)))
  return entrada.fontes
    .filter((f) => !DO_KNIP.test(f) && !importados.has(f))
    .map((arquivo) => ({ id, arquivo, detalhe: 'arquivo sem uso: não é código e nenhum arquivo do projeto o importa' }))
}
