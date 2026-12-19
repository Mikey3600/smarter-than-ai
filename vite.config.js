import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  test: { environment: 'jsdom' },
  plugins: [react(), tailwindcss()],
})
