import { loadConfig } from '../config/env'
import { createTriageService } from '../composition'

const config = loadConfig()
const triage = createTriageService(config)

const interval = config.triageIntervalMs

async function loop() {
  try {
    await triage.runOnce()
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, interval)
}

console.log(`worker de triagem rodando a cada ${interval}ms`)
loop()
