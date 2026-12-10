import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        // React and supabase-js are both needed before anything renders, so
        // splitting them out doesn't cut what a first-time visitor downloads
        // - it cuts what a returning one re-downloads. They're ~2/3 of the
        // entry chunk and change only when a dependency is upgraded, but
        // sharing a chunk with app code meant every deploy rehashed the lot
        // and invalidated it. Separate chunks keep them cached across the
        // frequent deploys where only app code moved.
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-supabase': ['@supabase/supabase-js']
          // posthog-js is no longer manual-chunked. It's now loaded lazily via a
          // dynamic import() inside initPostHog() (src/lib/analyticsClient.js),
          // which only runs post-consent, so Rollup already emits it as its own
          // async chunk off the first-paint path. Listing it in manualChunks as
          // well conflicts with that: the named chunk comes out empty and the
          // library ends up mis-split - so we let the dynamic import own it.
        }
      }
    }
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // The OCR engine is ~12MB of wasm-in-JS: fetched on first scan only, never precached.
        globIgnores: ['tesseract/**']
      },
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        id: '/',
        name: 'Slipmates',
        short_name: 'Slipmates',
        description: 'Compare odds and settle scores with your mates - leaderboards, streaks, and shared bet slips.',
        theme_color: '#0b1426',
        background_color: '#0b1426',
        display: 'standalone',
        start_url: '/',
        categories: ['sports', 'social', 'lifestyle'],
        // Android/Chrome: appears in the share sheet for images AND text/links, so a bookmaker screenshot or
        // Bet Share link can be sent straight in. Handled in src/sw.js; iOS ignores share_target.
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'slip', accept: ['image/*'] }] }
        },
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        screenshots: [
          {
            src: '/screenshots/mobile-home.png',
            sizes: '1080x2400',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Home feed with streaks and rank'
          },
          {
            src: '/screenshots/desktop-home.png',
            sizes: '2400x1350',
            type: 'image/png',
            form_factor: 'wide',
            label: 'Slipmates on desktop'
          }
        ]
      }
    })
  ],
  server: {
    fs: { strict: false },
    proxy: {
      '/api': {
        target: 'http://localhost:8888/.netlify/functions',
        rewrite: (path) => path.replace(/^\/api/, ''),
        changeOrigin: true
      }
    }
  }
})
