import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  let apiOrigin

  if (env.VITE_API_BASE_URL) {
    try {
      apiOrigin = new URL(env.VITE_API_BASE_URL).origin
    } catch {
      throw new Error('VITE_API_BASE_URL must be a valid absolute URL.')
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    server: apiOrigin ? { proxy: { '/api': { target: apiOrigin, changeOrigin: true } } } : undefined,
  }
})
