// Coletor do ESLint (`--format json --output-file`). Cada mensagem (erro ou warning: warning
// também é violação) vira um registro com o ID do mapa em regras-eslint.mjs. A saída JSON lista
// todo arquivo analisado, com ou sem problema: é o que a guarda de cobertura compara.
import { daRaiz, foraDaAnalise, lerJson, limpar, linksQuebrados, naoExecutou } from './comum.mjs'
import { REGRAS } from './regras-eslint.mjs'

// Mensagem sem regra (erro fatal de parsing; aviso de comentário de configuração ignorado por
// noInlineConfig) e regra ausente do mapa: o lint não passou, é G2. Nunca some.
const SEM_ID = 'G2'

export function coletar(entrada) {
  // Os links quebrados saem mesmo quando o ESLint aborta por causa deles.
  return [...linksQuebrados(entrada, 'G2'), ...coletarSaida(entrada)]
}

function coletarSaida(entrada) {
  const json = lerJson(entrada.saida)
  if (json.erro) return naoExecutou(entrada, `eslint não executou: ${json.erro}`)
  if (!Array.isArray(json.valor)) return naoExecutou(entrada, 'eslint: saída JSON fora do formato esperado')

  const registros = []
  const analisados = []
  for (const arquivo of json.valor) {
    const caminho = daRaiz(entrada.raiz, entrada.projeto, arquivo.filePath)
    analisados.push(caminho)
    for (const m of arquivo.messages ?? []) {
      let id = SEM_ID
      let regra = m.ruleId
      let aviso = ''
      if (!regra) {
        regra = m.fatal ? 'erro-fatal' : 'sem-regra'
      } else if (Object.hasOwn(REGRAS, regra)) {
        id = REGRAS[regra]
      } else {
        aviso = ' [regra fora do mapa scripts/gates/regras-eslint.mjs]'
      }
      const nivel = m.severity === 1 ? ' (warning)' : ''
      registros.push({ id, arquivo: caminho, detalhe: limpar(`${m.line ?? 0}:${m.column ?? 0} ${regra}${nivel} ${m.message}${aviso}`) })
    }
  }
  // 0 = sem problema, 1 = há problema; qualquer outro código é quebra da ferramenta.
  if (entrada.codigo !== 0 && (entrada.codigo !== 1 || registros.length === 0)) {
    registros.push(...naoExecutou(entrada, 'eslint terminou com erro de execução'))
  }
  registros.push(...foraDaAnalise(entrada, analisados, 'G2', 'análise do lint'))
  return registros
}
