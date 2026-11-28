import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const port = Number(process.env.WEB_PORT || 5173)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`WEB_PORT inválida: ${process.env.WEB_PORT}`)
}

export default defineConfig({
  plugins: [react()],
  server: {
    port,
    strictPort: true,
    host: process.env.WEB_HOST || undefined,
  },
})
