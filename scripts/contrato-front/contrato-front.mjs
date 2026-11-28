// Teste de contrato dos tipos do front (spec 21): chama a API de uma cópia no ar, escreve cada
// resposta real como literal num .ts que importa só tipos de web/src/api/ e deixa o `tsc` do front
// dizer se a resposta cabe no tipo. Sem parser de tipos próprio: quem compara é o compilador.
//
// Como o literal é escrito (cada escolha tem caso em contrato-front.test.mjs):
// - string sai como `"x" as const`: o tipo é o literal "x", que cabe em `string` e na união
//   `'open' | 'in_progress' | 'resolved'` (sem o `as const`, "open" viraria `string` e não caberia);
// - número, booleano e null saem como JSON; array e objeto ficam mutáveis (um `as const` no objeto
//   inteiro tornaria os arrays `readonly`, que não cabem em `Reply[]`);
// - a resposta vai para uma variável sem anotação e só depois é atribuída ao tipo: atribuir o
//   literal direto acusaria campo a mais (checagem de propriedade excedente), e campo a mais na
//   resposta não é falha (limite declarado na spec).
// - o token do login vira um marcador antes de ir para o disco (o tipo `string` continua conferido).
// - nos campos de DICIONARIOS (objetos cujas chaves são dados, como os status em `Stats.byStatus`),
//   as chaves que vieram saem também numa lista atribuída a `keyof` do tipo do campo: chave fora
//   das conhecidas (um status novo) falha, como um valor fora da união falharia em `Ticket.status`.
//   Nos outros objetos, chave a mais continua sendo campo a mais, que não é falha.
// Só aceita API local (localhost, 127.0.0.1, [::1]): envia as senhas da seed e cria dados.
// Saída: 0 os tipos batem; 1 divergência (erro do tsc); 2 erro de uso, API fora do ar ou resposta
// inesperada.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ehPrincipal, lerOpcoes, rodarCli, ErroDeUso } from '../lib/cli.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const PRAZO_REQUISICAO_MS = 10_000
const PRAZO_TSC_MS = 120_000

const CONTAS = {
  cliente: { email: 'cliente@balcao.dev', password: 'Cliente@123' },
  admin: { email: 'admin@balcao.dev', password: 'Admin@123' },
}

// Tipo do front → arquivo de web/src/api/ que o exporta.
const ORIGEM_DOS_TIPOS = {
  LoginResponse: 'auth',
  User: 'auth',
  Ticket: 'tickets',
  Reply: 'tickets',
  Attachment: 'tickets',
  TicketPage: 'tickets',
  TicketDetail: 'tickets',
  Stats: 'stats',
}

// Tipo do front → campos (de primeiro nível) cujas chaves são dados, não campos.
const DICIONARIOS = {
  Stats: ['byStatus', 'byCategory', 'byPriority'],
}

const HOSTS_LOCAIS = ['localhost', '127.0.0.1', '[::1]']
const MARCADOR_DO_TOKEN = '<token do login, omitido do arquivo>'

const USO = `uso: API_URL=<API> node scripts/contrato-front/contrato-front.mjs
  <API> é a linha "API:" da subida desta cópia (./scripts/up.sh); ou
  API_URL=$(node scripts/lib/ambiente.mjs obter API_URL) node scripts/contrato-front/contrato-front.mjs
  Só aceita host local (localhost, 127.0.0.1 ou [::1]): envia as senhas da seed e cria na cópia um
  chamado (do cliente da seed), uma resposta e um anexo; confere login, /me, criação, resposta,
  anexo, listagem, detalhe e stats com os tipos de web/src/api/. Quando falha, o .ts gerado fica
  em .balcao/contrato-front-*/.
Saída: 0 os tipos batem; 1 divergência; 2 erro de uso, API fora do ar ou resposta inesperada.`

// --- Geração do .ts -------------------------------------------------------------------------------

// `onde`: caminho do valor na resposta, para a mensagem de erro.
export function literal(valor, recuo = '', onde = 'resposta') {
  if (typeof valor === 'string') return `${JSON.stringify(valor)} as const`
  if (typeof valor === 'number' && !Number.isFinite(valor)) {
    throw new Error(`número não finito em ${onde} (${valor}): o JSON não tem essa forma, e o literal não teria tipo number`)
  }
  if (valor === null || typeof valor === 'number' || typeof valor === 'boolean') return JSON.stringify(valor)
  const dentro = `${recuo}  `
  if (Array.isArray(valor)) {
    if (valor.length === 0) return '[]'
    return `[\n${valor.map((v, i) => `${dentro}${literal(v, dentro, `${onde}[${i}]`)},`).join('\n')}\n${recuo}]`
  }
  if (typeof valor === 'object') {
    const chaves = Object.keys(valor)
    if (chaves.length === 0) return '{}'
    if (chaves.includes('__proto__')) {
      // Num literal de objeto, `"__proto__": x` troca o protótipo em vez de criar o campo.
      throw new Error(`chave "__proto__" em ${onde}: o literal gerado não a representaria como campo`)
    }
    return `{\n${chaves.map((c) => `${dentro}${JSON.stringify(c)}: ${literal(valor[c], dentro, `${onde}.${c}`)},`).join('\n')}\n${recuo}}`
  }
  throw new Error(`valor sem forma JSON em ${onde}: ${typeof valor}`)
}

// `conferencias`: [{ nome, rota, tipo, resposta, dicionarios? }] (`dicionarios`: campos cujas chaves
// são conferidas contra `keyof` do tipo do campo); `importarDe(tipo)`: especificador do módulo que
// exporta o tipo, relativo ao arquivo gerado. Devolve o texto e, por conferência, as linhas
// (1-based, inclusivas) do seu bloco e a linha de cada lista de chaves, para a leitura do resultado.
export function gerarArquivo(conferencias, importarDe) {
  const porModulo = new Map()
  for (const { tipo } of conferencias) {
    const modulo = importarDe(tipo)
    if (!porModulo.has(modulo)) porModulo.set(modulo, new Set())
    porModulo.get(modulo).add(tipo)
  }
  const linhas = ['// Gerado por scripts/contrato-front/contrato-front.mjs: não edite.']
  for (const [modulo, tipos] of porModulo) {
    linhas.push(`import type { ${[...tipos].sort().join(', ')} } from ${JSON.stringify(modulo)}`)
  }
  const blocos = []
  conferencias.forEach((c, i) => {
    linhas.push('')
    const inicio = linhas.length + 1
    linhas.push(`// ${c.nome}: ${c.rota} → ${c.tipo}`)
    linhas.push(...`const resposta${i} = ${literal(c.resposta, '', `${c.nome} (${c.rota})`)}`.split('\n'))
    linhas.push(`export const conferencia${i}: ${c.tipo} = resposta${i}`)
    const chaves = []
    for (const campo of c.dicionarios ?? []) {
      const valor = c.resposta?.[campo]
      // Campo ausente ou que não é objeto: a atribuição acima já acusa; não há chave a conferir.
      if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) continue
      const lista = Object.keys(valor).map((k) => `${JSON.stringify(k)} as const`).join(', ')
      linhas.push(`export const conferencia${i}_chaves${chaves.length}: (keyof NonNullable<${c.tipo}[${JSON.stringify(campo)}]>)[] = [${lista}]`)
      chaves.push({ linha: linhas.length, campo })
    }
    blocos.push({ nome: c.nome, rota: c.rota, tipo: c.tipo, inicio, fim: linhas.length, chaves })
  })
  return { texto: `${linhas.join('\n')}\n`, blocos }
}

// --- Leitura do resultado do tsc ------------------------------------------------------------------

// `saida`: texto do `tsc --pretty false`. Cada erro começa em `<arquivo>(<linha>,<coluna>): error`
// e continua nas linhas recuadas seguintes. Erro no arquivo gerado vai para a conferência dona da
// linha; erro em outro arquivo (o próprio front não compila) fica em `outros`.
export function lerResultado(saida, arquivoGerado, blocos) {
  const erros = []
  for (const linha of saida.split(/\r?\n/)) {
    const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(linha)
    if (m) erros.push({ arquivo: m[1], linha: Number(m[2]), codigo: m[4], texto: [m[5]] })
    else if (/^\s+\S/.test(linha) && erros.length > 0) erros.at(-1).texto.push(linha.trim())
    else if (/^error TS\d+:/.test(linha)) erros.push({ arquivo: null, linha: 0, codigo: '', texto: [linha] })
  }
  const nomeGerado = path.basename(arquivoGerado)
  const divergencias = []
  const outros = []
  for (const erro of erros) {
    const doGerado = erro.arquivo !== null && path.basename(erro.arquivo) === nomeGerado
    const bloco = doGerado ? blocos.find((b) => erro.linha >= b.inicio && erro.linha <= b.fim) : undefined
    // O tsc não nomeia o campo num erro da lista de chaves: o nome vem do bloco.
    const chave = bloco?.chaves?.find((k) => k.linha === erro.linha)
    const prefixo = chave ? `chave desconhecida em '${chave.campo}': ` : ''
    if (bloco) divergencias.push({ ...bloco, erro: `${prefixo}${erro.codigo}: ${erro.texto.join('\n  ')}` })
    else outros.push(erro.arquivo ? `${erro.arquivo}(${erro.linha}): ${erro.codigo}: ${erro.texto.join('\n  ')}` : erro.texto.join('\n  '))
  }
  return { divergencias, outros }
}

export function relatar({ divergencias, outros }) {
  const partes = []
  for (const d of divergencias) partes.push(`DIVERGE ${d.nome} (${d.rota}) → ${d.tipo}\n  ${d.erro}`)
  for (const o of outros) partes.push(`ERRO fora das conferências: ${o}`)
  return partes.join('\n')
}

// --- tsc ------------------------------------------------------------------------------------------

// tsconfig ao lado do arquivo gerado, herdando o do front (strict e o resto); troca só a lista de
// arquivos e o caminho do `vite/client` (de `types`), que seria procurado a partir da pasta deste
// tsconfig, fora de web/, e não seria achado (TS2688).
export function escreverTsconfig(pasta, arquivo, web) {
  const config = {
    extends: path.join(web, 'tsconfig.json'),
    compilerOptions: { noEmit: true, types: [path.join(web, 'node_modules', 'vite', 'client')] },
    files: [path.basename(arquivo)],
    include: [],
  }
  const caminho = path.join(pasta, 'tsconfig.json')
  fs.writeFileSync(caminho, `${JSON.stringify(config, null, 2)}\n`)
  return caminho
}

function caminhoDoTsc(web) {
  const tsc = path.join(web, 'node_modules', '.bin', 'tsc')
  if (!fs.existsSync(tsc)) {
    throw new Error(`não achei ${path.relative(RAIZ, tsc) || tsc}: rode ./scripts/up.sh (que faz o npm ci de web/) antes`)
  }
  return tsc
}

export function rodarTsc(tsconfig, web) {
  const r = spawnSync(caminhoDoTsc(web), ['-p', tsconfig, '--noEmit', '--pretty', 'false'], {
    encoding: 'utf8',
    timeout: PRAZO_TSC_MS,
  })
  if (r.error) throw new Error(`tsc não rodou: ${r.error.message}`)
  return { codigo: r.status, saida: `${r.stdout}${r.stderr}` }
}

// Gera o .ts e o tsconfig em `pasta`, roda o tsc (`compilar`, trocável no teste) e lê o resultado.
// Código diferente de 0 sem erro reconhecível é falha, nunca sucesso.
export function conferir(conferencias, { pasta, web, importarDe, compilar = rodarTsc }) {
  const arquivo = path.join(pasta, 'contrato.ts')
  const { texto, blocos } = gerarArquivo(conferencias, importarDe)
  fs.writeFileSync(arquivo, texto)
  const tsconfig = escreverTsconfig(pasta, arquivo, web)
  const { codigo, saida } = compilar(tsconfig, web)
  const resultado = lerResultado(saida, arquivo, blocos)
  if (codigo !== 0 && resultado.divergencias.length === 0 && resultado.outros.length === 0) {
    resultado.outros.push(`tsc saiu com ${codigo} sem erro reconhecível:\n${saida.trim()}`)
  }
  return { ...resultado, arquivo }
}

// --- Chamadas à API -------------------------------------------------------------------------------

async function chamar(apiUrl, metodo, rota, { token, json, form } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  let body
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  } else if (form) {
    body = form
  }
  let resposta
  let texto
  try {
    resposta = await fetch(`${apiUrl}${rota}`, {
      method: metodo,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(PRAZO_REQUISICAO_MS),
    })
    texto = await resposta.text()
  } catch (err) {
    throw new ErroDeAmbiente(`a API em ${apiUrl} não respondeu a ${metodo} ${rota} (${motivo(err)})`)
  }
  let dados
  try {
    dados = JSON.parse(texto)
  } catch {
    throw new ErroDeAmbiente(`${metodo} ${rota} respondeu ${resposta.status} sem JSON: ${texto.slice(0, 200)}`)
  }
  return { status: resposta.status, dados }
}

class ErroDeAmbiente extends Error {}

// O `fetch` do Node diz só "fetch failed"; o motivo (ECONNREFUSED, ENOTFOUND, prazo) está na causa.
function motivo(err) {
  if (err.name === 'TimeoutError') return `sem resposta em ${PRAZO_REQUISICAO_MS / 1000} s`
  const causa = err.cause
  return causa?.code || causa?.errors?.[0]?.code || causa?.message || err.message
}

function exigirCampo(dados, campo, metodo, rota) {
  if (dados?.[campo] === undefined || dados[campo] === null) {
    throw new ErroDeAmbiente(`${metodo} ${rota} veio sem o campo "${campo}", de que o teste precisa para seguir: ${JSON.stringify(dados).slice(0, 300)}`)
  }
  return dados[campo]
}

async function esperar(apiUrl, metodo, rota, statusEsperado, opcoes) {
  const { status, dados } = await chamar(apiUrl, metodo, rota, opcoes)
  if (status !== statusEsperado) {
    throw new ErroDeAmbiente(`${metodo} ${rota} respondeu ${status} (esperado ${statusEsperado}): ${JSON.stringify(dados).slice(0, 300)}`)
  }
  return dados
}

export async function coletarRespostas(apiUrl) {
  const saude = await chamar(apiUrl, 'GET', '/api/health')
  if (saude.status !== 200) throw new ErroDeAmbiente(`GET /api/health respondeu ${saude.status}: a cópia está no ar?`)

  const conferencias = []
  const anotar = (nome, metodo, rota, tipo, resposta) =>
    conferencias.push({ nome, rota: `${metodo} ${rota}`, tipo, resposta, dicionarios: DICIONARIOS[tipo] ?? [] })

  const login = await esperar(apiUrl, 'POST', '/api/auth/login', 200, { json: CONTAS.cliente })
  const token = exigirCampo(login, 'token', 'POST', '/api/auth/login')
  // O token não vai para o disco; um token que não é string fica como veio, para o tsc acusar.
  anotar('login', 'POST', '/api/auth/login', 'LoginResponse', typeof token === 'string' ? { ...login, token: MARCADOR_DO_TOKEN } : login)

  anotar('me', 'GET', '/api/auth/me', 'User', await esperar(apiUrl, 'GET', '/api/auth/me', 200, { token }))

  const titulo = `Contrato do front ${new Date().toISOString()}`
  const chamado = await esperar(apiUrl, 'POST', '/api/tickets', 201, {
    token,
    json: { title: titulo, description: 'Chamado criado pelo teste de contrato do front (scripts/contrato-front).' },
  })
  anotar('criação de chamado', 'POST', '/api/tickets', 'Ticket', chamado)

  const rotaChamado = `/api/tickets/${exigirCampo(chamado, 'id', 'POST', '/api/tickets')}`
  const resposta = await esperar(apiUrl, 'POST', `${rotaChamado}/replies`, 201, { token, json: { body: 'Resposta do teste de contrato do front.' } })
  anotar('resposta ao chamado', 'POST', '/api/tickets/:id/replies', 'Reply', resposta)

  const form = new FormData()
  form.append('file', new Blob(['anexo do teste de contrato do front\n'], { type: 'text/plain' }), 'contrato-front.txt')
  anotar('anexo', 'POST', '/api/tickets/:id/attachments', 'Attachment', await esperar(apiUrl, 'POST', `${rotaChamado}/attachments`, 201, { token, form }))

  // Array vazio cabe em qualquer `X[]`: sem item, nada do tipo do item seria conferido.
  const listagem = await esperar(apiUrl, 'GET', '/api/tickets?page=1', 200, { token })
  if (!Array.isArray(listagem?.items) || listagem.items.length === 0) {
    throw new ErroDeAmbiente(`GET /api/tickets?page=1 veio sem itens, mesmo depois de criar um chamado: ${JSON.stringify(listagem).slice(0, 300)}`)
  }
  anotar('listagem', 'GET', '/api/tickets?page=1', 'TicketPage', listagem)

  const detalhe = await esperar(apiUrl, 'GET', rotaChamado, 200, { token })
  if (!detalhe.replies?.length || !detalhe.attachments?.length) {
    throw new ErroDeAmbiente(`GET ${rotaChamado} veio sem a resposta ou o anexo recém-criados: ${JSON.stringify(detalhe).slice(0, 300)}`)
  }
  anotar('detalhe', 'GET', '/api/tickets/:id', 'TicketDetail', detalhe)

  const admin = await esperar(apiUrl, 'POST', '/api/auth/login', 200, { json: CONTAS.admin })
  const tokenAdmin = exigirCampo(admin, 'token', 'POST', '/api/auth/login')
  anotar('stats', 'GET', '/api/stats', 'Stats', await esperar(apiUrl, 'GET', '/api/stats', 200, { token: tokenAdmin }))

  return conferencias
}

// --- Linha de comando -----------------------------------------------------------------------------

// Devolve a origem (`http://localhost:4000`). Só host local: o script envia as senhas da seed e
// cria dados, e não há uso previsto contra outra máquina.
export function lerApiUrl(env) {
  const valor = (env.API_URL || '').trim()
  if (!valor) throw new ErroDeUso('falta API_URL (o endereço da API da cópia no ar)')
  let url
  try {
    url = new URL(valor)
  } catch {
    throw new ErroDeUso(`API_URL não é um endereço: "${valor}"`)
  }
  if (!HOSTS_LOCAIS.includes(url.hostname)) {
    throw new ErroDeUso(
      `API_URL aponta para "${url.hostname}": o script envia as senhas da seed e cria dados, por isso só roda contra a cópia local (${HOSTS_LOCAIS.join(', ')})`,
    )
  }
  return url.origin
}

// Pasta temporária da execução: dentro de .balcao/ da cópia (ignorada pelo Git); cada execução tem
// a sua, para duas rodadas ao mesmo tempo não se pisarem.
function criarPasta() {
  const base = path.join(RAIZ, '.balcao')
  fs.mkdirSync(base, { recursive: true })
  return fs.mkdtempSync(path.join(base, 'contrato-front-'))
}

async function principal(args) {
  lerOpcoes(args, {})
  const apiUrl = lerApiUrl(process.env)
  const web = path.join(RAIZ, 'web')
  caminhoDoTsc(web) // antes de criar dados na cópia
  let conferencias
  try {
    conferencias = await coletarRespostas(apiUrl)
  } catch (err) {
    if (!(err instanceof ErroDeAmbiente)) throw err
    console.error(`erro: ${err.message}`)
    console.error('Suba a cópia com ./scripts/up.sh e passe em API_URL a linha "API:" da subida.')
    return 2
  }

  const pasta = criarPasta()
  let resultado
  try {
    resultado = conferir(conferencias, {
      pasta,
      web,
      importarDe: (tipo) => {
        const alvo = path.join(web, 'src', 'api', ORIGEM_DOS_TIPOS[tipo])
        const rel = path.relative(pasta, alvo).split(path.sep).join('/')
        return rel.startsWith('.') ? rel : `./${rel}`
      },
    })
  } catch (err) {
    fs.rmSync(pasta, { recursive: true, force: true })
    throw err
  }
  const falhou = resultado.divergencias.length > 0 || resultado.outros.length > 0
  if (falhou) {
    console.error(relatar(resultado))
    console.error(`\ncontrato do front: DIVERGE. Arquivo gerado mantido em ${path.relative(RAIZ, pasta)}/ (apague depois de ler).`)
    return 1
  }
  fs.rmSync(pasta, { recursive: true, force: true })
  console.log(`contrato do front: ok, ${conferencias.length} respostas de ${apiUrl} cabem nos tipos de web/src/api/`)
  for (const c of conferencias) console.log(`  ${c.nome}: ${c.rota} → ${c.tipo}`)
  return 0
}

if (ehPrincipal(import.meta.url)) rodarCli(principal, USO)
