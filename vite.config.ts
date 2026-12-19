import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command }) => {
  const buildId = process.env.RENDER_GIT_COMMIT
    ? `${process.env.RENDER_GIT_COMMIT.slice(0, 8)}-${new Date().toISOString()}`
    : new Date().toISOString();

  return {
    define: {
      __APP_VERSION__: JSON.stringify(buildId)
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(command === 'build'
        ? [
            {
              name: 'emit-version-manifest',
              writeBundle(options: { dir?: string }) {
                const outDir = options.dir || path.resolve(__dirname, 'dist');
                fs.mkdirSync(outDir, { recursive: true });
                fs.writeFileSync(
                  path.join(outDir, 'version.json'),
                  JSON.stringify({ version: buildId, builtAt: new Date().toISOString() }, null, 2)
                );
              }
            },
            VitePWA({
              registerType: 'autoUpdate',
              manifestFilename: 'manifest.json',
              includeAssets: [
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
                'apple-touch-icon.png',
                'icon.png'
              ],
              manifest: {
                id: '/',
                short_name: 'DUKA OS',
                name: 'DUKA OS - Enterprise ERP & Smart POS Suite',
                description:
                  'High-density Smart Enterprise ERP & Retail Business Management Platform powered by Dev Tek Innovation.',
                start_url: '/?source=pwa',
                scope: '/',
                display: 'standalone',
                orientation: 'any',
                background_color: '#ffffff',
                theme_color: '#2563eb',
                lang: 'en',
                categories: ['business', 'finance', 'productivity'],
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any'
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any'
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable'
                  }
                ],
                shortcuts: [
                  {
                    name: 'POS Checkout Terminal',
                    short_name: 'POS',
                    description: 'Launch quick sales counter and receipt terminal',
                    url: '/?module=pos',
                    icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }]
                  },
                  {
                    name: 'Inventory & Stock Control',
                    short_name: 'Inventory',
                    description: 'Manage products, stock levels, and reorder alerts',
                    url: '/?module=inventory',
                    icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }]
                  }
                ]
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
                globIgnores: ['**/version.json', '**/api/**'],
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
                navigateFallback: '/index.html',
                navigateFallbackDenylist: [/^\/api\//, /^\/version\.json$/],
                skipWaiting: true,
                clientsClaim: true,
                cleanupOutdatedCaches: true,
                runtimeCaching: [
                  {
                    urlPattern: /\/(?:api\/version|version\.json)(?:\?.*)?$/i,
                    handler: 'NetworkOnly'
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-stylesheets',
                      expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }
                    }
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-webfonts',
                      expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 }
                    }
                  }
                ]
              },
              devOptions: {
                enabled: false
              }
            })
          ]
        : [
            {
              name: 'dev-pwa-virtual-stub',
              resolveId(id: string) {
                if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
              },
              load(id: string) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return async () => {}; }';
                }
              }
            }
          ])
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.')
      }
    },
    server: {
      host: true,
      allowedHosts: true,
      hmr: false,
      ws: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {}
    }
  };
});
