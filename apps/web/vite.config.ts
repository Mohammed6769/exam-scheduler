import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiOrigin = process.env['API_ORIGIN'] ?? ''

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: apiOrigin ? { '/api': { target: apiOrigin, rewrite: (path) => path.replace(/^\/api/, '') } } : {}
  }
})
