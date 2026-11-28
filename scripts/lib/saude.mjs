// Espera de saúde com prazo, sem curl: a URL precisa responder 200 enquanto o processo da cópia
// que deveria atendê-la continua vivo.
//
// O processo é conferido antes e depois de cada resposta: numa corrida de portas entre cópias, o
// 200 pode vir do processo de OUTRA cópia que ligou a mesma porta primeiro, enquanto o nosso
// ainda carrega (e vai morrer com EADDRINUSE). Resposta 200 com o nosso processo morto não vale.
import { setTimeout as esperar } from 'node:timers/promises'
import { ehPrincipal, lerOpcoes, rodarCli, inteiro, ErroDeUso } from './cli.mjs'
import { descreverCopia } from './identidade.mjs'
import { estaVivo, lerRegistro } from './processo.mjs'

const PRAZO_REQUISICAO_MS = 2_000
const INTERVALO_MS = 250

export async function responde200(url, prazoMs = PRAZO_REQUISICAO_MS) {
  try {
    const resposta = await fetch(url, { signal: AbortSignal.timeout(prazoMs), redirect: 'manual' })
    await resposta.body?.cancel()
    return resposta.status === 200
  } catch {
    return false
  }
}

// Resultados: 'ok', 'morreu' (o processo saiu antes de a URL responder) e 'prazo'.
export async function esperarSaude({ url, prazoMs, vivo, intervaloMs = INTERVALO_MS }) {
  const limite = Date.now() + prazoMs
  for (;;) {
    if (!vivo()) return 'morreu'
    if (await responde200(url)) return vivo() ? 'ok' : 'morreu'
    if (Date.now() >= limite) return 'prazo'
    await esperar(intervaloMs)
  }
}

const USO = `uso: node scripts/lib/saude.mjs esperar <url> --processo <nome> --prazo <s>
  espera <url> responder 200 enquanto o processo <nome> da cópia (registro de processo.mjs)
  continua vivo; a cópia é a que contém o diretório atual.
Saída: 0 respondeu 200; 1 prazo esgotado; 2 erro de uso; 3 o processo saiu antes.`

async function principal(args) {
  const { values, positionals } = lerOpcoes(args, {
    processo: { type: 'string' },
    prazo: { type: 'string' },
  })
  const [sub, url] = positionals
  if (sub !== 'esperar') throw new ErroDeUso(sub ? `subcomando desconhecido: ${sub}` : 'falta o subcomando')
  if (!url) throw new ErroDeUso('falta a URL')
  if (!values.processo) throw new ErroDeUso('falta --processo')
  const prazoMs = inteiro(values.prazo, '--prazo', 1, 3600) * 1000
  const estado = descreverCopia().estado
  const resultado = await esperarSaude({ url, prazoMs, vivo: () => estaVivo(lerRegistro(estado, values.processo)) })
  if (resultado === 'ok') return 0
  if (resultado === 'morreu') {
    console.error(`erro: "${values.processo}" saiu antes de ${url} responder 200`)
    return 3
  }
  console.error(`erro: ${url} não respondeu 200 em ${prazoMs / 1000} s`)
  return 1
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
