import { loadConfig } from './config/env'
import { createApiServices } from './composition'
import { createApp } from './http/app'

const config = loadConfig()

createApp({
  ...createApiServices(config),
  webOrigins: config.webOrigins,
  jwtSecret: config.jwtSecret,
  ai: { mode: config.aiMode, apiKey: config.openaiApiKey },
}).listen(config.port, () => {
  console.log(`API rodando em ${config.publicUrl}`)
})
