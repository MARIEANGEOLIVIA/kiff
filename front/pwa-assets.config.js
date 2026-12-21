import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Icônes PWA générées depuis le logo Kiff (fond bleu ciel du thème clair).
// Le logo est plus large que haut : fit « contain » pour ne pas le rogner.
const background = '#f3f9fe'
const contain = { fit: 'contain' }

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0.1, resizeOptions: { ...contain, background: 'transparent' } },
    maskable: { ...minimal2023Preset.maskable, padding: 0.3, resizeOptions: { ...contain, background } },
    apple: { ...minimal2023Preset.apple, padding: 0.3, resizeOptions: { ...contain, background } },
  },
  images: ['public/images/logo-kiff.png'],
})
