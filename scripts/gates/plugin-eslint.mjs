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

export default {
  meta: { name: 'eslint-plugin-balcao' },
  rules: {
    'g5-ambiente-so-na-config': g5,
    'g6-servico-sem-express-global': g6,
    'g10-sem-tag-que-esconde-export': g10,
    'r1-sem-endereco-fixo': r1,
    'r2-prisma-client-so-em-repositorios': r2,
  },
}
