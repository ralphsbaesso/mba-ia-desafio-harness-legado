import fs from 'fs'
import path from 'path'
import { parseEnv } from 'util'
import { z } from 'zod'

const DEFAULT_PORT = 4000
const DEFAULT_WEB_ORIGIN = 'http://localhost:5173'
const DEFAULT_UPLOAD_DIR = '/tmp/balcao/uploads'

function integer(name: string, min: number, max: number, fallback: number) {
  return z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined) return fallback
      const value = Number(raw.trim())
      if (!Number.isInteger(value) || value < min || value > max) {
        ctx.addIssue({
          code: 'custom',
          message: `${name} deve ser um inteiro entre ${min} e ${max}; recebido: "${raw}"`,
        })
        return z.NEVER
      }
      return value
    })
}

// `*` passa direto ao cors, como no legado; o resto precisa ser origem exata (sem caminho nem barra final).
function isOrigin(item: string) {
  if (item === '*') return true
  try {
    return new URL(item).origin === item
  } catch {
    return false
  }
}

const schema = z.object({
  DATABASE_URL: z.string({ error: 'DATABASE_URL é obrigatória' }),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: integer('PORT', 0, 65535, DEFAULT_PORT),
  JWT_SECRET: z.string().default('dev-secret'),
  // Como no legado: só o valor exato `openai` liga a OpenAI; qualquer outro é fake.
  AI_MODE: z
    .string()
    .optional()
    .transform((value): 'fake' | 'openai' => (value === 'openai' ? 'openai' : 'fake')),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z
    .string()
    .default(DEFAULT_UPLOAD_DIR)
    .transform((value) => path.resolve(value)),
  TRIAGE_INTERVAL_MS: integer('TRIAGE_INTERVAL_MS', 0, Number.MAX_SAFE_INTEGER, 2000),
  WEB_ORIGIN: z
    .string()
    .default(DEFAULT_WEB_ORIGIN)
    .transform((value, ctx) => {
      const origins = value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
      if (origins.length === 0) {
        ctx.addIssue({ code: 'custom', message: 'WEB_ORIGIN precisa de ao menos uma origem' })
        return z.NEVER
      }
      for (const origin of origins) {
        if (!isOrigin(origin)) {
          ctx.addIssue({
            code: 'custom',
            message: `WEB_ORIGIN tem um item que não é origem (esquema://host[:porta], sem caminho nem barra final): "${origin}"`,
          })
          return z.NEVER
        }
      }
      return origins
    }),
})

export type Config = {
  databaseUrl: string
  nodeEnv: 'development' | 'test' | 'production'
  port: number
  publicUrl: string
  jwtSecret: string
  aiMode: 'fake' | 'openai'
  openaiApiKey: string | undefined
  uploadDir: string
  triageIntervalMs: number
  webOrigins: string[]
}

// O .env é opcional (uso manual): variável já exportada no processo prevalece sobre o arquivo.
function loadOptionalEnvFile(file: string) {
  let content: string
  try {
    content = fs.readFileSync(file, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return
    throw err
  }
  for (const [key, value] of Object.entries(parseEnv(content))) {
    if (process.env[key] === undefined) process.env[key] = value
  }
}

// Variável vazia ou só com espaços conta como ausente (no legado, `process.env.X || padrão`).
function withoutBlankValues(source: Record<string, string | undefined>) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ''),
  )
}

function parseConfig(source: Record<string, string | undefined>): Config {
  const result = schema.safeParse(withoutBlankValues(source))
  if (!result.success) {
    throw new Error(`Configuração inválida:\n${z.prettifyError(result.error)}`)
  }
  const env = result.data
  return {
    databaseUrl: env.DATABASE_URL,
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    publicUrl: `http://localhost:${env.PORT}`,
    jwtSecret: env.JWT_SECRET,
    aiMode: env.AI_MODE,
    openaiApiKey: env.OPENAI_API_KEY,
    uploadDir: env.UPLOAD_DIR,
    triageIntervalMs: env.TRIAGE_INTERVAL_MS,
    webOrigins: env.WEB_ORIGIN,
  }
}

let processConfig: Config | undefined

// Sem argumento: lê o ambiente do processo (e o .env opcional) uma vez só e guarda o resultado.
export function loadConfig(source?: Record<string, string | undefined>): Config {
  if (source) return parseConfig(source)
  if (!processConfig) {
    loadOptionalEnvFile(path.resolve(__dirname, '..', '..', '.env'))
    processConfig = parseConfig(process.env)
  }
  return processConfig
}
