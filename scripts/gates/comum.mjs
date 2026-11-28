// Peças comuns aos coletores dos gates (spec 06). Um coletor é um módulo que exporta
// `coletar(entrada)` e devolve registros { id, arquivo, detalhe }:
//   entrada = { raiz, projeto, ids, config, codigo, saida, log, fontes, quebrados, opcoes, avisar }
//     raiz     caminho absoluto da raiz do repositório
//     projeto  pasta onde a ferramenta rodou, a partir da raiz ("api", "web" ou ".")
//     ids      IDs que a verificação guarda (lista); viram violação se a ferramenta não executou
//     config   arquivo de configuração da ferramenta, a partir da raiz (violação sem arquivo cai nele)
//     codigo   código de saída da ferramenta
//     saida    conteúdo do arquivo JSON da ferramenta (null se não existe)
//     log      stdout + stderr da ferramenta
//     fontes   arquivos das pastas `cobre` com as `extensoes` da verificação (a partir da raiz,
//              extensão sem diferenciar maiúsculas), que a ferramenta tem de ter analisado;
//              [] sem guarda; null se a listagem falhou
//     quebrados links simbólicos quebrados nas pastas `cobre` (qualquer extensão)
//     opcoes   opções da verificação (verificacoes.mjs)
//     avisar   avisar(texto): aviso que aparece na saída dos gates e não reprova (ex.: R7 em clone raso)
// `arquivo` sai sempre relativo à raiz, com "/".
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ambienteSemGit } from '../lib/identidade.mjs'

const LIMITE_DETALHE = 400

// Uma linha só, com tamanho limitado.
export function limpar(texto) {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim()
  return t.length > LIMITE_DETALHE ? `${t.slice(0, LIMITE_DETALHE - 3)}...` : t
}

// Caminho da ferramenta (relativo ao projeto ou absoluto) -> caminho a partir da raiz.
export function daRaiz(raiz, projeto, arquivo) {
  const absoluto = path.resolve(raiz, projeto, arquivo)
  return path.relative(raiz, absoluto).split(path.sep).join('/')
}

// Últimas linhas não vazias do log, para dizer por que a ferramenta não executou.
export function fimDoLog(log, linhas = 3) {
  const uteis = String(log ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  return uteis.slice(-linhas).join(' | ') || '(log vazio)'
}

// A ferramenta não executou (ou executou sem dizer o que falhou): uma violação por ID guardado,
// no arquivo de configuração.
export function naoExecutou(entrada, motivo) {
  const detalhe = limpar(`${motivo} (código ${entrada.codigo}): ${fimDoLog(entrada.log)}`)
  return entrada.ids.map((id) => ({ id, arquivo: entrada.config, detalhe }))
}

export function lerJson(texto) {
  if (texto == null) return { erro: 'a ferramenta não gravou a saída JSON' }
  try {
    return { valor: JSON.parse(texto) }
  } catch (e) {
    return { erro: `saída JSON inválida (${e.message})` }
  }
}

// Guarda de cobertura: arquivo de `fontes` que a ferramenta não analisou (fora de include,
// pasta com ponto, ignorado) vira violação `<id> <arquivo>`. `vistos`: caminhos a partir da raiz.
export function foraDaAnalise(entrada, vistos, id, oQue) {
  if (entrada.fontes === undefined) return []
  if (entrada.fontes === null) {
    return [{ id, arquivo: entrada.config, detalhe: 'guarda de cobertura sem a lista de arquivos (git ls-files falhou)' }]
  }
  const conjunto = new Set(vistos)
  return entrada.fontes
    .filter((f) => !conjunto.has(f))
    .map((arquivo) => ({ id, arquivo, detalhe: `fora da ${oQue} (${entrada.config} não analisa este arquivo)` }))
}

// Link simbólico quebrado nas pastas cobertas: nenhuma ferramenta consegue lê-lo (o ESLint
// chega a abortar), então ele mesmo é a violação.
export function linksQuebrados(entrada, id) {
  return (entrada.quebrados ?? []).map((arquivo) => ({ id, arquivo, detalhe: 'link simbólico quebrado (nenhuma ferramenta consegue analisar)' }))
}

// Arquivos das pastas cobertas, rastreados ou novos (respeitando o .gitignore): `fontes` com as
// extensões pedidas (sem diferenciar maiúsculas; '*' = todo arquivo) e `quebrados`, links
// simbólicos sem destino.
// Sem `cobre`, não há guarda. Se o git falha, fontes = null (a guarda acusa).
// Sem as variáveis GIT_* herdadas: com GIT_DIR e GIT_WORK_TREE de outro repositório (um hook de
// fora, um `git --git-dir/--work-tree`) a lista vinha vazia e a guarda ficava muda. Dentro do
// pre-commit desta cópia, o índice do commit (GIT_INDEX_FILE, temporário em `commit -a` ou
// `commit <arquivo>`) não importa: `--others` traz do disco o que não está nele.
export function listarFontes(raiz, cobre, extensoes = []) {
  if (!cobre || cobre.length === 0) return { fontes: undefined, quebrados: [] }
  let lista
  try {
    lista = execFileSync('git', ['-C', raiz, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...cobre], {
      encoding: 'utf8',
      env: ambienteSemGit(),
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000, // git preso (trava de índice, disco) vira "listagem falhou", não trava os gates
    })
  } catch {
    return { fontes: null, quebrados: [] }
  }
  const ext = extensoes.includes('*') ? /(?:)/ : new RegExp(`\\.(${extensoes.join('|')})$`, 'i')
  const fontes = []
  const quebrados = []
  for (const f of new Set(lista.split('\0'))) {
    if (!f) continue
    const absoluto = path.join(raiz, f)
    let existe = false
    let eLink = false
    try {
      eLink = fs.lstatSync(absoluto).isSymbolicLink()
      existe = fs.statSync(absoluto).isFile()
    } catch {
      // apagado (ainda no índice) ou link quebrado
    }
    if (eLink && !existe) quebrados.push(f)
    else if (existe && ext.test(f)) fontes.push(f)
  }
  return { fontes: fontes.sort(), quebrados: quebrados.sort() }
}
