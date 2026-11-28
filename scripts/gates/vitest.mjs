// Coletor do vitest (`--reporter=json --outputFile`). Arquivo de teste com falha, que nem
// carrega ou em que nenhum teste rodou vira `<ID> <arquivo de teste>`. Zero testes encontrados é
// falha (cai na config).
import { daRaiz, lerJson, limpar, naoExecutou } from './comum.mjs'

function primeiraLinha(texto) {
  return String(texto ?? '').split('\n').find((l) => l.trim()) ?? ''
}

export function coletar(entrada) {
  const json = lerJson(entrada.saida)
  if (json.erro) return naoExecutou(entrada, `vitest não executou: ${json.erro}`)
  const r = json.valor
  if (!r || !Array.isArray(r.testResults)) return naoExecutou(entrada, 'vitest: saída JSON fora do formato esperado')

  const [id] = entrada.ids
  const registros = []
  for (const arquivo of r.testResults) {
    const caminho = daRaiz(entrada.raiz, entrada.projeto, arquivo.name)
    const testes = arquivo.assertionResults ?? []
    if (arquivo.status !== 'failed') {
      // Arquivo em que nada rodou (tudo skip/todo, ou um describe.skip por fora): os testes dele
      // não "rodam e passam". Um it.skip ao lado de testes que rodam continua aceito.
      if (!testes.some((t) => t.status === 'passed' || t.status === 'failed')) {
        registros.push({ id, arquivo: caminho, detalhe: 'nenhum teste executado neste arquivo (todos pulados ou todo)' })
      }
      continue
    }
    const falhos = testes.filter((t) => t.status === 'failed')
    if (falhos.length === 0) {
      registros.push({ id, arquivo: caminho, detalhe: limpar(`não carregou: ${primeiraLinha(arquivo.message) || 'sem mensagem'}`) })
    }
    for (const t of falhos) {
      registros.push({
        id,
        arquivo: caminho,
        detalhe: limpar(`teste "${t.fullName ?? t.title}": ${primeiraLinha((t.failureMessages ?? [])[0])}`),
      })
    }
  }

  if (r.testResults.length === 0 || (r.numTotalTests === 0 && registros.length === 0)) {
    return [...registros, ...naoExecutou(entrada, 'vitest: nenhum teste encontrado')]
  }
  // Falha sem arquivo culpado (erro não tratado, código != 0 com tudo passando): cai na config.
  if (registros.length === 0 && (entrada.codigo !== 0 || r.success === false)) {
    return naoExecutou(entrada, 'vitest falhou sem arquivo de teste com falha')
  }
  return registros
}
