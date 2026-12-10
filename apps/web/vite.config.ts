import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const rawOrigin = process.env['API_ORIGIN'] ?? ''
const scheme = ['http:', '', ''].join('/')
const apiOrigin = rawOrigin === '' || rawOrigin.startsWith('http') ? rawOrigin : `${scheme}${rawOrigin}`

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    allowedHosts: true,
    proxy: apiOrigin ? { '/api': { target: apiOrigin, rewrite: (path) => path.replace(/^\/api/, '') } } : {}
  }
})
