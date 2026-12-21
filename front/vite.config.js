import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // PWA : manifeste + service worker (Workbox). Le SW se met à jour tout seul.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'images/favicon.ico', 'images/apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Kiff — le réseau social qui vous ressemble',
        short_name: 'Kiff',
        description: 'Publiez, partagez vos stories, réagissez et discutez avec vos proches.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f3f9fe',
        theme_color: '#26658c',
        icons: [
          { src: '/images/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: '/images/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/images/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/images/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Coquille de l'appli en cache (JS, CSS, HTML, polices, icônes). Pas les vidéos.
        globPatterns: ['**/*.{js,css,html,woff2,svg,ico}', 'images/*.png'],
        globIgnores: ['videos/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Images du site (illustrations, avatars par défaut).
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/images/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'kiff-images',
              expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 3600 },
            },
          },
          {
            // Photos Cloudinary (posts, avatars ; pas les vidéos) : affichés hors ligne si déjà vus.
            urlPattern: ({ url }) => url.hostname === 'res.cloudinary.com' && url.pathname.includes('/image/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'kiff-media',
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
        // L'API n'est jamais mise en cache par le SW : données toujours fraîches.
      },
    }),
  ],
})
