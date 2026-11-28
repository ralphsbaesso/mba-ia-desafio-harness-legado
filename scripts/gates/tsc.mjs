// Coletor do `tsc --noEmit --pretty false [--listFiles]` (G1). O tsc não tem saída JSON: lê o texto.
//   src/a.ts(3,5): error TS2322: mensagem      -> erro no arquivo (caminho relativo ao projeto)
//     linha indentada                          -> continuação da mensagem anterior
//   error TS5023: mensagem                     -> erro sem arquivo: cai no tsconfig
//   /caminho/absoluto/arquivo.ts               -> arquivo do programa (--listFiles), para a guarda
// Opção semEntradaOk (passada das declarações próprias, que normalmente não existem): se o único
// erro do log é "No inputs were found" (TS18003), não há o que checar. Qualquer outro erro junto
// conta, inclusive o próprio TS18003.
import path from 'node:path'
import { daRaiz, foraDaAnalise, limpar, naoExecutou } from './comum.mjs'

const COM_ARQUIVO = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/
const SEM_ARQUIVO = /^error (TS\d+): (.*)$/

export function coletar(entrada) {
  const [id] = entrada.ids
  const registros = []
  const listados = []
  let atual = null
  for (const linha of String(entrada.log ?? '').split('\n')) {
    let m
    if ((m = COM_ARQUIVO.exec(linha))) {
      atual = { codigo: m[4], arquivo: daRaiz(entrada.raiz, entrada.projeto, m[1]), partes: [`${m[2]}:${m[3]} ${m[4]} ${m[5]}`] }
      registros.push(atual)
    } else if ((m = SEM_ARQUIVO.exec(linha))) {
      atual = { codigo: m[1], arquivo: entrada.config, partes: [`${m[1]} ${m[2]}`] }
      registros.push(atual)
    } else if (atual && /^\s+\S/.test(linha)) {
      atual.partes.push(linha.trim())
    } else {
      atual = null
      if (path.isAbsolute(linha.trim())) listados.push(daRaiz(entrada.raiz, entrada.projeto, linha.trim()))
    }
  }
  const soSemEntrada = entrada.opcoes?.semEntradaOk === true && registros.length > 0 && registros.every((r) => r.codigo === 'TS18003')
  if (soSemEntrada) return []

  const saida = registros.map((r) => ({ id, arquivo: r.arquivo, detalhe: limpar(r.partes.join(' ')) }))
  if (entrada.codigo !== 0 && saida.length === 0) return naoExecutou(entrada, 'tsc falhou sem erro de tipo reconhecível')
  saida.push(...foraDaAnalise(entrada, listados, id, 'verificação de tipos'))
  return saida
}
