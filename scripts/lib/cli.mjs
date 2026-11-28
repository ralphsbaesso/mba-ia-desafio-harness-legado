// Apoio comum aos módulos de scripts/lib usados por linha de comando.
// Convenção de saída: 0 = sim/feito, 1 = resposta negativa (porta ocupada, processo morto,
// trava de outra execução), 2 = erro de uso ou falha inesperada.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// `import.meta.main` só existe a partir do Node 24; o piso é 22.0.
export function ehPrincipal(metaUrl) {
  if (!process.argv[1]) return false
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(metaUrl))
  } catch {
    return false
  }
}

export function lerOpcoes(args, options) {
  try {
    return parseArgs({ args, options, allowPositionals: true, strict: true })
  } catch (err) {
    throw new ErroDeUso(err.message)
  }
}

export class ErroDeUso extends Error {}

export function inteiro(texto, nome, min = 1, max = 65535) {
  const valor = Number(texto)
  if (texto === undefined || texto === '' || !Number.isInteger(valor) || valor < min || valor > max) {
    throw new ErroDeUso(`${nome} precisa ser um inteiro entre ${min} e ${max}; recebido: "${texto ?? ''}"`)
  }
  return valor
}

export function rodarCli(principal, uso) {
  Promise.resolve()
    .then(() => principal(process.argv.slice(2)))
    .then(
      (codigo) => {
        process.exitCode = codigo ?? 0
      },
      (err) => {
        console.error(`erro: ${err.message}`)
        if (err instanceof ErroDeUso) console.error(uso)
        process.exitCode = 2
      },
    )
}
