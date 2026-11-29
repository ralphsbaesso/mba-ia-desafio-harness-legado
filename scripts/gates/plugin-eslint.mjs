// Plugin ESLint local do Balcão (`balcao/...`): regras próprias dos gates que o ESLint acusa. Usado
// por api/eslint.config.mjs e web/eslint.config.mjs; o mapa regra -> ID fica em regras-eslint.mjs.
// Sem dependência: só a AST do parser que a config já usa (typescript-eslint).
//
// g5-ambiente-so-na-config (G5, spec 07): escrita pela raiz, não pela forma. Acusa toda referência
// ao objeto `process` (identificador, inclusive sombreado por variável local: é raro e seguro
// acusar), `globalThis`/`global` usados para outra coisa que não um membro de nome fixo diferente
// de `process` (pega `globalThis.process`, `globalThis['process']`, `const g = globalThis`,
// `globalThis[k]`), import/export/require/`import()`/`typeof import()` de `process` ou
// `node:process`, e todo `import.meta`. Não acusa nome de propriedade (`obj.process`,
// `{ process: 1 }`, campo de tipo/classe) nem o `global` de `declare global { ... }`. A exceção
// (pasta de config) é feita na config, por `ignores`.
//
// g6-servico-sem-express-global (G6): o namespace global `Express` (`Express.Request`,
// `Express.Multer.File`) vem dos tipos de express/multer sem nenhum import, e o dependency-cruiser
// não o vê. Acusa toda referência ao identificador `Express` (tipo, herança, `typeof`, genérico);
// nome de propriedade não conta. Ligada só em src/services/.
//
// g10-sem-tag-que-esconde-export (G10, spec 08): o knip deixa de acusar, sem opção para desligar,
// o export ou membro anotado com `@public`, `@beta` ou `@alias` (knip/dist/util/tag.js,
// isAlwaysIgnored). Ele lê a tag em qualquer comentário de bloco e em comentário de linha que
// começa a linha, com o mesmo recorte de nome (`@` + letras, dígitos e `_`, diferenciando
// maiúsculas). A regra acusa a tag em todo comentário (de linha em qualquer posição: acusar a mais
// é o lado seguro). `@internal` só esconde no modo --production, que os gates não usam.
//
// r1-sem-endereco-fixo (R1, spec 09): endereço fixo em literal fora da config. Olha todo texto
// literal do código (string, cada trecho de template literal e o template inteiro com as
// expressões trocadas por nada, texto de JSX e a soma `'a' + 'b'` de literais), nunca comentário.
// Pega `localhost` (sem diferenciar maiúsculas, também `api.localhost`; não `localhostname` nem
// `meulocalhost`: outro nome de host), `127.x.x.x`, `0.0.0.0`, `::1`/`[::1]` e caminho absoluto em
// `/tmp` (`/tmp`, `/tmp/x`, `file:///tmp/x`; não `tmp`, `./tmp`, `/api/tmp` nem `/tmpx`). Fica fora:
// valor montado em tempo de execução (`os.tmpdir()`, variável), outras grafias do loopback
// (`0:0:0:0:0:0:0:1`, `2130706433`). Ligada em src/ menos src/config/ (exceção pela config, `ignores`).
//
// r2-prisma-client-so-em-repositorios (R2, spec 09): `new` ou `extends` de PrismaClient fora de
// src/repositories/. Reconhece o nome `PrismaClient`, o acesso por membro (`Prisma.PrismaClient`,
// `pc.PrismaClient` de `import * as pc`, `require('@prisma/client').PrismaClient`), o alias de
// import (`import { PrismaClient as P }`, `import P = Prisma.PrismaClient`), a desestruturação
// (`const { PrismaClient: P } = ...`) e a cópia (`const P = PrismaClient`). Uso só como tipo
// (`import type`, anotação) não é instância e não é acusado. Fica fora: construção indireta
// (`Reflect.construct`, fábrica de terceiros). Ligada em src/ da API menos src/repositories/.
//
// r6-erro-em-rota-so-por-domain-error (R6, spec 18): rota não monta resposta de erro à mão. O alvo
// é o objeto de resposta, achado pela POSIÇÃO e nunca pelo nome: o 2º parâmetro (e o 3º, se a função
// tem quatro: tratador de erro) de toda função passada a `<x>.<verbo>`/`use`/`all`/`param` (verbo =
// os métodos HTTP do Node, a lista do Express), direto, embrulhada em chamada (`asyncHandler(fn)`),
// em lista ou pelo nome de uma função do mesmo arquivo; e todo parâmetro anotado com o `Response` do
// express (`import { Response [as R] } from 'express'`, `<ns>.Response` de import do express,
// `Express.Response`; o `Response` global do fetch não conta). A partir dele: variável que o recebe
// (`const r = res`, `r = res`), parâmetro de função do mesmo arquivo que o recebe (`negar(res)`) e o
// retorno de método chamado nele (`res.set(...).status(...)`). Acusa: `status`/`sendStatus`/
// `writeHead` fora de chamada direta com literal numérico < 400 no 1º argumento (por ponto, colchete,
// chamada opcional, `as`; guardar o método também conta); `res[k]`; escrita em `statusCode`;
// desestruturação de `status`, `sendStatus`, `writeHead`, `statusCode`, chave calculada ou resto; e
// as formas do Express 4 que também mudam o status: `send`/`json`/`jsonp` com dois argumentos ou com
// literal >= 400, `redirect` com dois argumentos sem literal < 400 na frente.
// Fica fora (docs/gates.md#r6): corpo de erro com status 200, `next(err)`, helper fora do arquivo,
// handler tirado de objeto ou de outro arquivo sem a anotação, objeto guardado em lista/propriedade/
// retorno, resto e `arguments`, manipulação por reflexão (`Object.assign`, `Reflect`), pelo socket ou
// por `req.res`. Ligada só em src/http/routes/.
//
// r8-sem-assercao-que-burla-o-tipo (R8, spec 23): asserção de tipo que o compilador não confere.
// Acusa a asserção (`x as T` ou `<T>x`) para `never` (o tipo que cabe em todo lugar), também em
// intersecção (`x as T & never`), e a dupla asserção por `unknown` (`x as unknown as T`,
// `<T><unknown>x`) ou por lista de `unknown` (`unknown[]`, `readonly unknown[]`, `Array<unknown>`,
// `ReadonlyArray<unknown>`), com a de dentro achada através de `satisfies`, `!` e vírgula
// (`((x as unknown) satisfies unknown)! as T`). Não acusa `as unknown` ou `as unknown[]` sozinhos,
// `never[]`, `as const`, `as T` simples (o compilador confere a compatibilidade) nem `as any`, que
// já é G2 (no-explicit-any). Fica fora (docs/gates.md#r8): alias de `never`/`unknown`, valor `unknown`
// guardado antes da segunda asserção, função genérica que devolve `T` de `unknown`, `JSON.parse`,
// `Object.assign`, `{} as T`. Ligada em todo arquivo de api/ e web/ que o lint cobre.

import { METHODS } from 'node:http'

const MODULOS_PROCESS = new Set(['process', 'node:process'])
const GLOBAIS = new Set(['globalThis', 'global'])

// Nome da propriedade quando é fixo (`a.b`, `a['b']`, a[`b`]); null quando é calculado.
function nomeFixo(membro) {
  const p = membro.property
  if (!membro.computed) return p.type === 'Identifier' ? p.name : null
  if (p.type === 'Literal' && typeof p.value === 'string') return p.value
  if (p.type === 'TemplateLiteral' && p.expressions.length === 0) return p.quasis[0].value.cooked
  return null
}

function textoFixo(no) {
  if (!no) return null
  if (no.type === 'Literal' && typeof no.value === 'string') return no.value
  if (no.type === 'TemplateLiteral' && no.expressions.length === 0) return no.quasis[0].value.cooked
  if (no.type === 'TSLiteralType') return textoFixo(no.literal)
  return null
}

// O identificador está numa posição de nome (membro não computado, chave de objeto, campo de tipo
// ou de classe, lado direito de nome qualificado, o `global` de `declare global`), não de
// referência. Qualquer outra posição conta como referência: acusar a mais (rótulo, membro de enum,
// nome importado/exportado) é o lado seguro.
function eNome(no) {
  const pai = no.parent
  if (!pai) return false
  switch (pai.type) {
    case 'MemberExpression':
      return pai.property === no && !pai.computed
    case 'Property':
      return pai.key === no && !pai.computed && !pai.shorthand
    case 'PropertyDefinition':
    case 'MethodDefinition':
    case 'TSPropertySignature':
    case 'TSMethodSignature':
      return pai.key === no && !pai.computed
    case 'TSQualifiedName':
      return pai.right === no
    case 'TSModuleDeclaration':
      return pai.id === no && pai.kind === 'global'
    default:
      return false
  }
}

const g5 = {
  meta: {
    type: 'problem',
    docs: { description: 'G5: process e import.meta só na pasta de config (api/src/config/, web/src/config/)' },
    schema: [],
    messages: {
      process: 'G5: `process` fora da config. Leia o ambiente pela config (api/src/config/).',
      global: 'G5: `{{nome}}` usado de forma que pode alcançar `process`. Use a config (api/src/config/).',
      modulo: "G5: módulo '{{modulo}}' fora da config. Leia o ambiente pela config (api/src/config/).",
      meta: 'G5: `import.meta` fora da config. Leia o ambiente pela config (web/src/config/).',
    },
  },
  create(context) {
    const modulo = (no, fonte) => {
      const m = textoFixo(fonte)
      if (m !== null && MODULOS_PROCESS.has(m)) context.report({ node: no, messageId: 'modulo', data: { modulo: m } })
    }
    return {
      Identifier(no) {
        if (eNome(no)) return
        if (no.name === 'process') {
          context.report({ node: no, messageId: 'process' })
        } else if (GLOBAIS.has(no.name)) {
          const pai = no.parent
          const membroInofensivo = pai.type === 'MemberExpression' && pai.object === no && ![null, 'process', ...GLOBAIS].includes(nomeFixo(pai))
          if (!membroInofensivo) context.report({ node: no, messageId: 'global', data: { nome: no.name } })
        }
      },
      MetaProperty(no) {
        if (no.meta.name === 'import' && no.property.name === 'meta') context.report({ node: no, messageId: 'meta' })
      },
      ImportDeclaration: (no) => modulo(no, no.source),
      ExportAllDeclaration: (no) => modulo(no, no.source),
      ExportNamedDeclaration: (no) => no.source && modulo(no, no.source),
      ImportExpression: (no) => modulo(no, no.source),
      TSExternalModuleReference: (no) => modulo(no, no.expression),
      TSImportType: (no) => modulo(no, no.argument),
      CallExpression(no) {
        const c = no.callee
        const eRequire = (c.type === 'Identifier' && c.name === 'require') || (c.type === 'MemberExpression' && nomeFixo(c) === 'require')
        if (eRequire) modulo(no, no.arguments[0])
      },
    }
  },
}

const g6 = {
  meta: {
    type: 'problem',
    docs: { description: 'G6: serviço não usa o namespace global Express (tipos de express/multer)' },
    schema: [],
    messages: { express: 'G6: `Express.` em serviço traz os tipos de express/multer sem import. O serviço não conhece HTTP.' },
  },
  create(context) {
    return {
      'Identifier[name="Express"]'(no) {
        if (!eNome(no)) context.report({ node: no, messageId: 'express' })
      },
    }
  },
}

const TAG_QUE_ESCONDE = /@(public|beta|alias)(?![A-Za-z0-9_])/

const g10 = {
  meta: {
    type: 'problem',
    docs: { description: 'G10: sem as tags @public, @beta e @alias, que fazem o knip ignorar export sem uso' },
    schema: [],
    messages: { tag: 'G10: a tag `@{{tag}}` faz o knip ignorar o export sem uso. Tire a tag; export sem uso se apaga.' },
  },
  create(context) {
    return {
      Program() {
        for (const comentario of context.sourceCode.getAllComments()) {
          const m = TAG_QUE_ESCONDE.exec(comentario.value)
          if (m) context.report({ loc: comentario.loc, messageId: 'tag', data: { tag: m[1] } })
        }
      },
    }
  },
}

// Cada padrão com o rótulo que vai na mensagem. As bordas evitam outro nome que só contém o
// endereço (`localhostname`, `10.0.0.0`, `/var/tmp`, `/tmpx`).
const ENDERECOS_FIXOS = [
  [/(?<![A-Za-z0-9_-])localhost(?![A-Za-z0-9_-])/i, 'localhost'],
  [/(?<![0-9.])127\.\d{1,3}\.\d{1,3}\.\d{1,3}(?![0-9])/, '127.x.x.x'],
  [/(?<![0-9.])0\.0\.0\.0(?![0-9])/, '0.0.0.0'],
  [/(?<![\w:.])::1(?![\w:])/, '::1'],
  [/(?<![\w.~-])\/tmp(?![\w.-])/, '/tmp'],
]

function enderecoFixo(texto) {
  if (typeof texto !== 'string') return null
  for (const [padrao, rotulo] of ENDERECOS_FIXOS) if (padrao.test(texto)) return rotulo
  return null
}

// Texto de um template com as expressões trocadas por nada (`http://${h}localhost` -> `http://localhost`).
const textoDoTemplate = (no) => no.quasis.map((q) => q.value.cooked ?? q.value.raw).join('')

// Soma de literais com `+`: o que é fixo vira texto; o resto, nada ('local' + x + 'host' -> 'localhost').
function textoDaSoma(no) {
  if (no.type === 'BinaryExpression' && no.operator === '+') return textoDaSoma(no.left) + textoDaSoma(no.right)
  if (no.type === 'Literal' && typeof no.value === 'string') return no.value
  if (no.type === 'TemplateLiteral') return textoDoTemplate(no)
  return ''
}

const r1 = {
  meta: {
    type: 'problem',
    docs: { description: 'R1: sem endereço fixo (localhost, 127.x, 0.0.0.0, ::1, /tmp) em literal fora da config' },
    schema: [],
    messages: {
      endereco: 'R1: endereço fixo ({{rotulo}}) fora da config. O endereço vem da config (api/src/config/, web/src/config/), que lê o ambiente da cópia.',
    },
  },
  create(context) {
    const conferir = (no, texto) => {
      const rotulo = enderecoFixo(texto)
      if (rotulo) context.report({ node: no, messageId: 'endereco', data: { rotulo } })
    }
    return {
      Literal(no) {
        if (typeof no.value === 'string') conferir(no, no.value)
      },
      TemplateLiteral(no) {
        for (const q of no.quasis) conferir(q, q.value.cooked ?? q.value.raw)
        if (no.expressions.length > 0) conferir(no, textoDoTemplate(no))
      },
      JSXText: (no) => conferir(no, no.value),
      BinaryExpression(no) {
        const pai = no.parent
        if (no.operator !== '+' || (pai?.type === 'BinaryExpression' && pai.operator === '+')) return
        conferir(no, textoDaSoma(no))
      },
    }
  },
}

const CLIENTE = 'PrismaClient'

// Tira o que não muda o valor: `(x as T)`, `x!`, `a?.b`, `(a, b)`.
function semEmbrulho(no) {
  let n = no
  for (;;) {
    if (!n) return n
    if (['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'ChainExpression'].includes(n.type)) n = n.expression
    else if (n.type === 'SequenceExpression') n = n.expressions.at(-1)
    else return n
  }
}

const r2 = {
  meta: {
    type: 'problem',
    docs: { description: 'R2: PrismaClient só é instanciado em src/repositories/' },
    schema: [],
    messages: {
      instancia: 'R2: PrismaClient instanciado fora de src/repositories/. Use createPrismaClient (src/repositories/prisma.ts), chamado pela composição.',
    },
  },
  create(context) {
    const nomes = new Set([CLIENTE]) // nomes locais que valem PrismaClient
    const copias = [] // [nome, valor]: `const P = <valor>`
    const usos = [] // callee de `new` e superclasse
    const eCliente = (bruto) => {
      const no = semEmbrulho(bruto)
      if (!no) return false
      if (no.type === 'Identifier') return nomes.has(no.name)
      if (no.type === 'MemberExpression') return nomeFixo(no) === CLIENTE
      if (no.type === 'ConditionalExpression') return eCliente(no.consequent) || eCliente(no.alternate)
      if (no.type === 'LogicalExpression') return eCliente(no.left) || eCliente(no.right)
      return false
    }
    const nomeDaChave = (p) => (p.key.type === 'Identifier' ? p.key.name : textoFixo(p.key))
    return {
      ImportSpecifier(no) {
        const importado = no.imported.type === 'Identifier' ? no.imported.name : no.imported.value
        if (importado === CLIENTE) nomes.add(no.local.name)
      },
      TSImportEqualsDeclaration(no) {
        const ref = no.moduleReference
        if (ref.type === 'TSQualifiedName' && ref.right.name === CLIENTE) nomes.add(no.id.name)
      },
      VariableDeclarator(no) {
        if (!no.init) return
        if (no.id.type === 'Identifier') copias.push([no.id.name, no.init])
        if (no.id.type !== 'ObjectPattern') return
        for (const p of no.id.properties) {
          if (p.type !== 'Property' || p.computed || nomeDaChave(p) !== CLIENTE) continue
          const alvo = p.value.type === 'AssignmentPattern' ? p.value.left : p.value
          if (alvo.type === 'Identifier') nomes.add(alvo.name)
        }
      },
      NewExpression: (no) => usos.push([no, no.callee]),
      ClassDeclaration: (no) => no.superClass && usos.push([no, no.superClass]),
      ClassExpression: (no) => no.superClass && usos.push([no, no.superClass]),
      'Program:exit'() {
        // Cópia de cópia (`const A = PrismaClient; const B = A`): repete até não mudar.
        let mudou = true
        while (mudou) {
          mudou = false
          for (const [nome, valor] of copias) {
            if (!nomes.has(nome) && eCliente(valor)) {
              nomes.add(nome)
              mudou = true
            }
          }
        }
        for (const [no, alvo] of usos) if (eCliente(alvo)) context.report({ node: no, messageId: 'instancia' })
      },
    }
  },
}

// Métodos de registro de rota do Express: os verbos HTTP do Node (a mesma lista do Express), mais
// `all`, `use` e `param`.
const REGISTRO_DE_ROTA = new Set([...METHODS.map((m) => m.toLowerCase()), 'all', 'use', 'param'])
const METODOS_DE_STATUS = new Set(['status', 'sendStatus', 'writeHead'])
const CHAVES_PROIBIDAS = new Set(['status', 'sendStatus', 'writeHead', 'statusCode'])
const CORPO_COM_STATUS = new Set(['send', 'json', 'jsonp'])
const EMBRULHO_DO_VALOR = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'ChainExpression'])
const eFuncao = (no) => ['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration'].includes(no?.type)
// O `this: T` do TypeScript não ocupa posição em tempo de execução.
const parametros = (fn) => fn.params.filter((p) => !(p.type === 'Identifier' && p.name === 'this'))
const statusDeSucesso = (no) => no?.type === 'Literal' && typeof no.value === 'number' && no.value < 400
const numeroDeErro = (no) => no?.type === 'Literal' && typeof no.value === 'number' && no.value >= 400

// Sobe pelos embrulhos que não mudam o valor (`(res as R)`, `res!`, `res?.`).
function subirEmbrulho(no) {
  let n = no
  while (n.parent && EMBRULHO_DO_VALOR.has(n.parent.type) && n.parent.expression === n) n = n.parent
  return n
}

const r6 = {
  meta: {
    type: 'problem',
    docs: { description: 'R6: rota não monta resposta de erro; erro sai por DomainError (status no mapa de http/errors.ts)' },
    schema: [],
    messages: {
      status: 'R6: `{{metodo}}` com status que não é literal menor que 400. Erro em rota sai por `throw new DomainError(...)` (status no mapa de api/src/http/errors.ts).',
      metodo: 'R6: `{{metodo}}` do objeto de resposta usado fora de chamada direta. Erro em rota sai por `throw new DomainError(...)`.',
      calculado: 'R6: acesso calculado ao objeto de resposta. Chame o método pelo nome; erro em rota sai por `throw new DomainError(...)`.',
      statusCode: 'R6: escrita em `statusCode` do objeto de resposta. Erro em rota sai por `throw new DomainError(...)`.',
      corpo: 'R6: `{{metodo}}` na forma que também define o status. Use `res.{{metodo}}(corpo)`; erro em rota sai por `throw new DomainError(...)`.',
      desestruturacao: 'R6: desestruturação do objeto de resposta que extrai o status (ou tudo, por resto/chave calculada). Erro em rota sai por `throw new DomainError(...)`.',
    },
  },
  create(context) {
    const sc = context.sourceCode
    const registros = [] // [chamada, nome do método]
    const funcoes = []
    const tiposResponse = new Set() // nomes locais do `Response` importado de express
    const modulosExpress = new Set(['Express']) // `X.Response`: namespace global ou import do express
    const avisados = new Set()
    const avisar = (no, messageId, data) => {
      if (avisados.has(no)) return
      avisados.add(no)
      context.report({ node: no, messageId, data })
    }

    // Variável que um identificador referencia ou declara.
    const variavelDe = (id) => {
      for (let s = sc.getScope(id); s; s = s.upper) {
        const ref = s.references.find((r) => r.identifier === id)
        if (ref) return ref.resolved
        for (const v of s.variables) if (v.identifiers.includes(id)) return v
      }
      return null
    }

    // Funções de rota num argumento: direto, embrulhada em chamada, em lista, pelo nome no arquivo.
    const handlers = (bruto, saida, vistos = new Set()) => {
      const no = semEmbrulho(bruto)
      if (!no || vistos.has(no)) return
      vistos.add(no)
      if (eFuncao(no)) saida.push(no)
      else if (no.type === 'CallExpression') for (const a of no.arguments) handlers(a, saida, vistos)
      else if (no.type === 'ArrayExpression') for (const e of no.elements) handlers(e, saida, vistos)
      else if (no.type === 'Identifier') {
        for (const d of variavelDe(no)?.defs ?? []) {
          if (d.type === 'FunctionName') handlers(d.node, saida, vistos)
          else if (d.type === 'Variable' && d.node.init) handlers(d.node.init, saida, vistos)
        }
      }
    }
    const funcaoLocal = (callee) => {
      const fns = []
      if (semEmbrulho(callee)?.type === 'Identifier') handlers(callee, fns)
      return fns[0] ?? null
    }

    const marcados = new Set()
    const fila = []
    const desestruturacao = (padrao) => {
      for (const p of padrao.properties) {
        const chave = p.type === 'Property' ? (p.computed ? textoFixo(p.key) : p.key.name ?? textoFixo(p.key)) : null
        if (chave === null || CHAVES_PROIBIDAS.has(chave)) avisar(p, 'desestruturacao')
      }
    }
    // Um nó de declaração (parâmetro, `const x`, destino de `=`) que recebe o objeto.
    const alvo = (bruto) => {
      let no = bruto
      if (no?.type === 'TSParameterProperty') no = no.parameter
      if (no?.type === 'AssignmentPattern') no = no.left
      if (no?.type === 'ObjectPattern') return desestruturacao(no)
      if (no?.type !== 'Identifier') return
      const v = variavelDe(no)
      if (v && !marcados.has(v)) {
        marcados.add(v)
        fila.push(v)
      }
    }

    // Uma expressão que vale o objeto de resposta: o que o uso faz com ele.
    function usar(expr) {
      const n = subirEmbrulho(expr)
      const p = n.parent
      if (p.type === 'MemberExpression' && p.object === n) {
        const nome = nomeFixo(p)
        if (nome === null) return avisar(p, 'calculado')
        const c = subirEmbrulho(p)
        const chamada = c.parent?.type === 'CallExpression' && c.parent.callee === c ? c.parent : null
        const args = chamada?.arguments ?? []
        if (METODOS_DE_STATUS.has(nome)) {
          if (!chamada) return avisar(p, 'metodo', { metodo: nome })
          if (!statusDeSucesso(args[0])) return avisar(chamada, 'status', { metodo: nome })
        }
        if (nome === 'statusCode') {
          const e = subirEmbrulho(p)
          if ((e.parent.type === 'AssignmentExpression' && e.parent.left === e) || e.parent.type === 'UpdateExpression') avisar(p, 'statusCode')
          return
        }
        if (!chamada) return
        if (CORPO_COM_STATUS.has(nome) && (args.length >= 2 || numeroDeErro(args[0]))) return avisar(chamada, 'corpo', { metodo: nome })
        if (nome === 'redirect' && args.length >= 2 && !statusDeSucesso(args[0])) return avisar(chamada, 'status', { metodo: nome })
        return usar(chamada) // os métodos do Express devolvem o próprio objeto
      }
      if (p.type === 'VariableDeclarator' && p.init === n) return alvo(p.id)
      if (p.type === 'AssignmentExpression' && p.right === n) return alvo(p.left)
      if (p.type === 'CallExpression' && p.arguments.includes(n)) {
        const f = funcaoLocal(p.callee)
        if (f) alvo(parametros(f)[p.arguments.indexOf(n)])
      }
    }

    const anotadoComResponse = (param) => {
      const no = param.type === 'TSParameterProperty' ? param.parameter : param.type === 'AssignmentPattern' ? param.left : param
      const t = no.typeAnnotation?.typeAnnotation
      if (t?.type !== 'TSTypeReference') return false
      const nome = t.typeName
      if (nome.type === 'Identifier') return tiposResponse.has(nome.name)
      return nome.type === 'TSQualifiedName' && nome.right.name === 'Response' && nome.left.type === 'Identifier' && modulosExpress.has(nome.left.name)
    }

    return {
      ImportDeclaration(no) {
        if (no.source.value !== 'express') return
        for (const e of no.specifiers) {
          if (e.type !== 'ImportSpecifier') modulosExpress.add(e.local.name)
          else if ((e.imported.name ?? e.imported.value) === 'Response') tiposResponse.add(e.local.name)
        }
      },
      CallExpression(no) {
        const callee = semEmbrulho(no.callee)
        const nome = callee.type === 'MemberExpression' ? nomeFixo(callee) : null
        if (nome !== null && REGISTRO_DE_ROTA.has(nome)) registros.push([no, nome])
      },
      ':function'(no) {
        funcoes.push(no)
      },
      'Program:exit'() {
        for (const [chamada, metodo] of registros) {
          const fns = []
          for (const a of chamada.arguments) handlers(a, fns)
          for (const fn of fns) {
            const ps = parametros(fn)
            alvo(ps[1])
            if (ps.length >= 4 && metodo !== 'param') alvo(ps[2]) // (err, req, res, next)
          }
        }
        for (const fn of funcoes) for (const param of fn.params) if (anotadoComResponse(param)) alvo(param)
        while (fila.length > 0) for (const ref of fila.shift().references) if (ref.isRead()) usar(ref.identifier)
      },
    }
  },
}

const ASSERCOES = new Set(['TSAsExpression', 'TSTypeAssertion'])

// A asserção logo abaixo desta, pulando o que não muda o tipo afirmado (`satisfies`, `!`, `(a, b)`).
function assercaoDeDentro(no) {
  let n = no.expression
  for (;;) {
    if (n.type === 'TSSatisfiesExpression' || n.type === 'TSNonNullExpression') n = n.expression
    else if (n.type === 'SequenceExpression') n = n.expressions.at(-1)
    else return ASSERCOES.has(n.type) ? n : null
  }
}

const eUnknown = (t) => t?.type === 'TSUnknownKeyword'
const LISTAS = new Set(['Array', 'ReadonlyArray'])

// `unknown` ou lista de `unknown`: o tipo que aceita tudo, direto ou um nível dentro de lista.
function tipoQueAceitaTudo(t) {
  if (eUnknown(t)) return true
  if (t.type === 'TSTypeOperator' && t.operator === 'readonly') return tipoQueAceitaTudo(t.typeAnnotation)
  if (t.type === 'TSArrayType') return eUnknown(t.elementType)
  if (t.type === 'TSTypeReference' && t.typeName.type === 'Identifier' && LISTAS.has(t.typeName.name)) {
    return eUnknown(t.typeArguments?.params[0])
  }
  return false
}

// `never` sozinho ou como parte de uma intersecção (`T & never` é `never`).
const eNever = (t) => t.type === 'TSNeverKeyword' || (t.type === 'TSIntersectionType' && t.types.some(eNever))

const r8 = {
  meta: {
    type: 'problem',
    docs: { description: 'R8: sem asserção que burla o compilador (`as never`, `as unknown as T`)' },
    schema: [],
    messages: {
      never: 'R8: asserção para `never` cala o compilador. Dê ao valor o tipo de verdade (em teste, monte o objeto completo ou declare o tipo parcial que o código recebe).',
      dupla: 'R8: dupla asserção por `unknown` cala o compilador. Dê ao valor o tipo de verdade (em teste, monte o objeto completo ou declare o tipo parcial que o código recebe).',
    },
  },
  create(context) {
    const conferir = (no) => {
      if (eNever(no.typeAnnotation)) return context.report({ node: no, messageId: 'never' })
      const dentro = assercaoDeDentro(no)
      if (dentro && tipoQueAceitaTudo(dentro.typeAnnotation)) context.report({ node: no, messageId: 'dupla' })
    }
    return { TSAsExpression: conferir, TSTypeAssertion: conferir }
  },
}

export default {
  meta: { name: 'eslint-plugin-balcao' },
  rules: {
    'g5-ambiente-so-na-config': g5,
    'g6-servico-sem-express-global': g6,
    'g10-sem-tag-que-esconde-export': g10,
    'r1-sem-endereco-fixo': r1,
    'r2-prisma-client-so-em-repositorios': r2,
    'r6-erro-em-rota-so-por-domain-error': r6,
    'r8-sem-assercao-que-burla-o-tipo': r8,
  },
}
