// Sonda de porta livre, sem lsof/ss.
//
// Duas sondas, porque nenhuma sozinha basta nos dois sistemas:
// - conexão em 127.0.0.1 e ::1: enxerga quem escuta em 127.0.0.1, 0.0.0.0, ::1 e :: (dual-stack),
//   e funciona igual em Linux e macOS;
// - tentativa de ligar a porta em cada endereço: pega o que não aceita conexão a tempo e quem
//   escuta só num IP de rede (a API escuta em todas as interfaces e falharia ali). No macOS o
//   SO_REUSEADDR que o libuv liga permite ligar 127.0.0.1 com 0.0.0.0 já ocupado, por isso a
//   conexão vem primeiro.
import net from 'node:net'
import { ehPrincipal, lerOpcoes, rodarCli, inteiro, ErroDeUso } from './cli.mjs'

const ENDERECOS_CONEXAO = ['127.0.0.1', '::1']
const ENDERECOS_LIGACAO = ['127.0.0.1', '0.0.0.0', '::1', '::']
// Erros de "este endereço não existe aqui" (máquina sem IPv6): não contam como porta ocupada.
const SEM_ENDERECO = new Set(['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EPROTONOSUPPORT', 'ENETUNREACH', 'EHOSTUNREACH', 'EINVAL'])
const PRAZO_CONEXAO_MS = 1000

function alguemEscuta(host, porta) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: porta })
    const fim = (resultado) => {
      socket.destroy()
      resolve(resultado)
    }
    socket.setTimeout(PRAZO_CONEXAO_MS, () => fim(false))
    socket.once('connect', () => fim(true))
    socket.once('error', () => fim(false))
  })
}

function consegueLigar(host, porta) {
  return new Promise((resolve, reject) => {
    const servidor = net.createServer()
    servidor.unref()
    servidor.once('error', (err) => {
      if (err.code === 'EADDRINUSE' || err.code === 'EACCES') resolve(false)
      else if (SEM_ENDERECO.has(err.code)) resolve(true)
      else reject(err)
    })
    servidor.listen({ host, port: porta, exclusive: true }, () => servidor.close(() => resolve(true)))
  })
}

export async function portaLivre(porta) {
  for (const host of ENDERECOS_CONEXAO) {
    if (await alguemEscuta(host, porta)) return false
  }
  // Em sequência: ligar dois endereços sobrepostos ao mesmo tempo faria a sonda colidir consigo mesma.
  for (const host of ENDERECOS_LIGACAO) {
    if (!(await consegueLigar(host, porta))) return false
  }
  return true
}

export async function proximaPortaLivre(inicio, { evitar = [], limite = 200 } = {}) {
  const evitadas = new Set(evitar.map(Number))
  for (let porta = inicio, tentativas = 0; porta <= 65535 && tentativas < limite; porta++) {
    if (evitadas.has(porta)) continue
    tentativas++
    if (await portaLivre(porta)) return porta
  }
  throw new Error(`nenhuma porta livre em ${limite} tentativas a partir de ${inicio}`)
}

const USO = `uso: node scripts/lib/porta.mjs livre <porta>
       node scripts/lib/porta.mjs proxima <inicio> [--evitar 4000,5173]
  livre    imprime "livre" ou "ocupada"
  proxima  imprime a primeira porta livre >= inicio, pulando as de --evitar (até 200 tentativas)
Saída: 0 livre/achou; 1 ocupada; 2 erro (uso inválido, nenhuma porta livre).`

async function principal(args) {
  const { values, positionals } = lerOpcoes(args, { evitar: { type: 'string' } })
  const [sub, valor] = positionals
  if (sub === 'livre') {
    const livre = await portaLivre(inteiro(valor, 'porta'))
    console.log(livre ? 'livre' : 'ocupada')
    return livre ? 0 : 1
  }
  if (sub === 'proxima') {
    const evitar = values.evitar ? values.evitar.split(',').filter(Boolean).map((p) => inteiro(p, '--evitar')) : []
    console.log(await proximaPortaLivre(inteiro(valor, 'inicio'), { evitar }))
    return 0
  }
  throw new ErroDeUso(sub ? `subcomando desconhecido: ${sub}` : 'falta o subcomando')
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
