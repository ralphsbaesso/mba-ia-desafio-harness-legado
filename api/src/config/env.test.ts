import path from 'path'
import { describe, expect, it } from 'vitest'
import { loadConfig } from './env'

const DATABASE_URL = 'postgresql://u:p@db:5432/balcao'

describe('loadConfig', () => {
  it('só com DATABASE_URL usa todos os padrões de hoje', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      databaseUrl: DATABASE_URL,
      nodeEnv: 'development',
      port: 4000,
      publicUrl: 'http://localhost:4000',
      jwtSecret: 'dev-secret',
      aiMode: 'fake',
      openaiApiKey: undefined,
      uploadDir: '/tmp/balcao/uploads',
      triageIntervalMs: 2000,
      webOrigins: ['http://localhost:5173'],
    })
  })

  it('trata valor vazio ou só com espaços como ausente', () => {
    const blank = { PORT: '', TRIAGE_INTERVAL_MS: '   ', JWT_SECRET: '', UPLOAD_DIR: ' ', WEB_ORIGIN: '', AI_MODE: '' }
    expect(loadConfig({ DATABASE_URL, ...blank })).toEqual(loadConfig({ DATABASE_URL }))
  })

  it('aceita WEB_ORIGIN em lista separada por vírgula, com espaços', () => {
    const config = loadConfig({ DATABASE_URL, WEB_ORIGIN: ' http://localhost:5273 , http://127.0.0.1:5273,' })
    expect(config.webOrigins).toEqual(['http://localhost:5273', 'http://127.0.0.1:5273'])
  })

  it('aceita `*` em WEB_ORIGIN', () => {
    expect(loadConfig({ DATABASE_URL, WEB_ORIGIN: '*' }).webOrigins).toEqual(['*'])
  })

  it('recusa item de WEB_ORIGIN que não é origem, dizendo qual', () => {
    expect(() => loadConfig({ DATABASE_URL, WEB_ORIGIN: 'http://localhost:5273/' })).toThrow(/"http:\/\/localhost:5273\/"/)
    expect(() => loadConfig({ DATABASE_URL, WEB_ORIGIN: 'http://localhost:5273,localhost:5273' })).toThrow(/"localhost:5273"/)
  })

  it('usa fake para AI_MODE desconhecido e openai só para o valor exato', () => {
    expect(loadConfig({ DATABASE_URL, AI_MODE: 'OpenAI' }).aiMode).toBe('fake')
    expect(loadConfig({ DATABASE_URL, AI_MODE: 'mock' }).aiMode).toBe('fake')
    expect(loadConfig({ DATABASE_URL, AI_MODE: 'openai' }).aiMode).toBe('openai')
  })

  it('exige DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL é obrigatória/)
  })

  it('recusa PORT não numérico, dizendo o valor recebido', () => {
    expect(() => loadConfig({ DATABASE_URL, PORT: 'abc' })).toThrow(/PORT deve ser um inteiro entre 0 e 65535; recebido: "abc"/)
  })

  it('lê PORT e TRIAGE_INTERVAL_MS como número', () => {
    const config = loadConfig({ DATABASE_URL, PORT: '4100', TRIAGE_INTERVAL_MS: '500' })
    expect(config.port).toBe(4100)
    expect(config.publicUrl).toBe('http://localhost:4100')
    expect(config.triageIntervalMs).toBe(500)
  })

  it('torna UPLOAD_DIR relativo em absoluto', () => {
    expect(loadConfig({ DATABASE_URL, UPLOAD_DIR: 'anexos' }).uploadDir).toBe(path.resolve('anexos'))
  })
})
