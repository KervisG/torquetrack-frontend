import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// `API_PROXY_TARGET` (en `.env.local`) apunta el frontend local a otro
// backend, por ejemplo producción, sin tocar el backend local. Sin prefijo
// `VITE_`: solo lo lee este archivo y no llega al bundle.
// Es un objeto y no una función: `vitest.config.ts` lo combina con `mergeConfig`.
// Modo vacío: se leen `.env` y `.env.local`, que valen para cualquier modo.
const LOCAL_API = 'http://127.0.0.1:8010'
const apiTarget = loadEnv('', process.cwd(), '').API_PROXY_TARGET || LOCAL_API

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      '@radix-ui/react-dialog',
      '@radix-ui/react-label',
      '@radix-ui/react-select',
      '@radix-ui/react-separator',
      '@radix-ui/react-slot',
    ],
  },
  build: {
    rolldownOptions: {
      output: {
        // Las dependencias cambian menos que el código de la app: en chunks
        // propios el navegador las conserva en cache entre deploys. React y el
        // router van aparte para que ningún chunk supere los 500 kB.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/]\.pnpm[\\/](react|react-dom|react-router|scheduler)@/,
              priority: 2,
            },
            // Recharts y las dependencias que solo usa él quedan fuera de `vendor`
            // (que carga la tienda): sin grupo, Rolldown las deja en el chunk lazy
            // del dashboard. Un grupo propio no sirve: arrastra sus dependencias
            // (react, clsx) y la tienda terminaría precargándolo.
            {
              name: 'vendor',
              test: /^(?!.*node_modules[\\/]\.pnpm[\\/](?:recharts|victory-vendor|d3-[a-z-]+|internmap|@reduxjs\+toolkit|react-redux|redux|redux-thunk|reselect|immer|decimal\.js-light|es-toolkit|eventemitter3|tiny-invariant|use-sync-external-store|react-is)@).*node_modules[\\/]/,
              priority: 1,
            },
          ],
        },
      },
    },
  },
  server: {
    // Docker publica Django en el host como 8010 (ver backend/docker-compose.yml).
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        // Django valida `Origin` y `Referer` contra su propio dominio en cada
        // POST: el proxy los reescribe para que un backend remoto acepte el CSRF.
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('origin', apiTarget)
            const referer = proxyReq.getHeader('referer')
            if (typeof referer === 'string') {
              proxyReq.setHeader('referer', `${apiTarget}${new URL(referer).pathname}`)
            }
          })
        },
      },
    },
  },
})
