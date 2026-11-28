import { loadConfig } from './config/env'
import { createApp } from './http/app'

const config = loadConfig()

createApp({ webOrigins: config.webOrigins }).listen(config.port, () => {
  console.log(`API rodando em ${config.publicUrl}`)
})
