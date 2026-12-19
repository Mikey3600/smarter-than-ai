import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  test: { environment: 'jsdom' },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        globIgnores: ['**/dataset.json', '**/pairs.json', '**/images/**', '**/pairs/**', '**/react-three-fiber*', '**/Robot3D*', '**/ShaderBG*'],
        runtimeCaching: [
          { urlPattern: /\/assets\/(react-three-fiber|Robot3D|ShaderBG).*\.js$/, handler: 'CacheFirst', options: { cacheName: 'three-chunks', expiration: { maxEntries: 6 } } },
          { urlPattern: /\/(images|pairs)\/.*\.jpg$/, handler: 'CacheFirst', options: { cacheName: 'game-images', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 } } },
          { urlPattern: /\/(dataset|pairs)\.json$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'game-data' } },
        ],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'Are You Really Smarter Than AI?',
        short_name: 'SmarterThanAI',
        display: 'standalone',
        theme_color: '#000000',
        background_color: '#000000',
      },
    }),
  ],
})
