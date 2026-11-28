// Arquivo de ambiente da cópia (.balcao/env): gerado e lido só por este módulo.
//
// Formato: uma linha CHAVE=<valor em JSON> (sempre string entre aspas duplas). Quem passa as
// variáveis aos processos é o leitor daqui (`executar` ou `--ambiente` do lançador), nunca
// `source` do bash nem `--env-file` do Node.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ehPrincipal, lerOpcoes, rodarCli, inteiro, ErroDeUso } from './cli.mjs'
import { descreverCopia } from './identidade.mjs'

const CHAVE = /^[A-Za-z_][A-Za-z0-9_]*$/

// Credenciais e banco fixos no docker-compose.yml; só a porta do host muda por cópia.
const USUARIO_DB = 'balcao'
const SENHA_DB = 'balcao'
const NOME_DB = 'balcao'

export function montarAmbiente({ raiz, identidade, portaApi, portaWeb, portaDb }) {
  const estado = path.join(raiz, '.balcao')
  const api = `http://localhost:${portaApi}`
  return {
    BALCAO_IDENTIDADE: identidade,
    BALCAO_RAIZ: raiz,
    BALCAO_ESTADO: estado,
    BALCAO_PORTA_DB: String(portaDb),
    DATABASE_URL: `postgresql://${USUARIO_DB}:${SENHA_DB}@127.0.0.1:${portaDb}/${NOME_DB}`,
    NODE_ENV: 'development',
    PORT: String(portaApi),
    JWT_SECRET: 'dev-secret',
    AI_MODE: 'fake',
    // Vazio de propósito: exportada vazia, impede que um api/.env antigo injete uma chave
    // (a config só preenche variável ausente e trata vazia como não informada).
    OPENAI_API_KEY: '',
    UPLOAD_DIR: path.join(estado, 'uploads'),
    TRIAGE_INTERVAL_MS: '2000',
    WEB_ORIGIN: `http://localhost:${portaWeb},http://127.0.0.1:${portaWeb}`,
    WEB_PORT: String(portaWeb),
    WEB_HOST: '127.0.0.1',
    VITE_API_URL: api,
    API_URL: api,
  }
}

export function formatarAmbiente(vars) {
  const linhas = ['# Gerado por scripts/lib/ambiente.mjs. Não edite à mão: a subida regera este arquivo.']
  for (const [chave, valor] of Object.entries(vars)) {
    if (!CHAVE.test(chave)) throw new Error(`nome de variável inválido: "${chave}"`)
    linhas.push(`${chave}=${JSON.stringify(String(valor))}`)
  }
  return linhas.join('\n') + '\n'
}

export function interpretarAmbiente(texto, origem = 'ambiente') {
  const vars = {}
  texto.split('\n').forEach((linha, i) => {
    if (linha.trim() === '' || linha.startsWith('#')) return
    const erro = (motivo) => new Error(`${origem}, linha ${i + 1}: ${motivo}`)
    const igual = linha.indexOf('=')
    const chave = linha.slice(0, igual)
    if (igual < 1 || !CHAVE.test(chave)) throw erro('esperado CHAVE=<string JSON>')
    let valor
    try {
      valor = JSON.parse(linha.slice(igual + 1))
    } catch {
      valor = undefined
    }
    if (typeof valor !== 'string') throw erro(`o valor de ${chave} não é uma string JSON`)
    vars[chave] = valor
  })
  return vars
}

export function escreverAmbiente(arquivo, vars) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true })
  // Escreve ao lado e renomeia: quem lê nunca vê o arquivo pela metade.
  const temporario = `${arquivo}.${process.pid}.tmp`
  fs.writeFileSync(temporario, formatarAmbiente(vars), { mode: 0o600 })
  fs.renameSync(temporario, arquivo)
}

export function lerAmbiente(arquivo) {
  return interpretarAmbiente(fs.readFileSync(arquivo, 'utf8'), arquivo)
}

const USO = `uso: node scripts/lib/ambiente.mjs <subcomando> [--dir <pasta>]
  gerar --porta-api N --porta-web N --porta-db N   grava <raiz>/.balcao/env completo e imprime o caminho
  obter <CHAVE>                                    imprime o valor (depois da primeira subida)
  executar -- <comando> [args...]                  roda o comando com as variáveis do arquivo
A cópia é a que contém o diretório atual, ou --dir.
Saída: 0 ok; 1 (obter) chave ausente ou arquivo ainda não gerado; 2 erro (uso inválido,
arquivo corrompido); executar devolve o código do comando.`

function principal(args) {
  const { values, positionals } = lerOpcoes(args, {
    dir: { type: 'string' },
    'porta-api': { type: 'string' },
    'porta-web': { type: 'string' },
    'porta-db': { type: 'string' },
  })
  const [sub, ...resto] = positionals
  if (!['gerar', 'obter', 'executar'].includes(sub)) {
    throw new ErroDeUso(sub ? `subcomando desconhecido: ${sub}` : 'falta o subcomando')
  }
  const copia = descreverCopia(values.dir ?? process.cwd())
  const arquivo = path.join(copia.estado, 'env')

  if (sub === 'gerar') {
    const vars = montarAmbiente({
      raiz: copia.raiz,
      identidade: copia.identidade,
      portaApi: inteiro(values['porta-api'], '--porta-api'),
      portaWeb: inteiro(values['porta-web'], '--porta-web'),
      portaDb: inteiro(values['porta-db'], '--porta-db'),
    })
    escreverAmbiente(arquivo, vars)
    console.log(arquivo)
    return 0
  }
  if (sub === 'obter') {
    if (!resto[0]) throw new ErroDeUso('falta a CHAVE')
    // Arquivo ausente é a primeira subida da cópia: responde como chave ausente (a subida chama com
    // o stderr silenciado); quem chama à mão fica sabendo por quê.
    if (!fs.existsSync(arquivo)) {
      console.error('esta cópia ainda não tem ambiente: rode ./scripts/up.sh')
      return 1
    }
    const vars = lerAmbiente(arquivo)
    if (!Object.hasOwn(vars, resto[0])) return 1
    console.log(vars[resto[0]])
    return 0
  }
  if (resto.length === 0) throw new ErroDeUso('falta o comando depois de --')
  const vars = lerAmbiente(arquivo)
  const r = spawnSync(resto[0], resto.slice(1), { stdio: 'inherit', env: { ...process.env, ...vars } })
  if (r.error) throw new Error(`não foi possível executar "${resto[0]}": ${r.error.message}`)
  // Morte por sinal vira 128 + número, como no shell.
  return r.status ?? 128 + (os.constants.signals[r.signal] ?? 0)
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
