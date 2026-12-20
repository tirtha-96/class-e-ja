import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** The headers Cloudflare Pages will send, so tests run under the same security policy. */
function pagesHeaders(): Record<string, string> {
  const file = readFileSync(`${import.meta.dirname}/public/_headers`, 'utf8');
  const [everywhere = ''] = file.split('\n\n');
  return Object.fromEntries(
    everywhere
      .split('\n')
      .slice(1)
      .filter(Boolean)
      .map((line): [string, string] => {
        const colon = line.indexOf(':');
        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}

export default defineConfig({
  preview: { headers: pagesHeaders() },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Only needed to scan a PDF, and bigger than the rest of the app together.
        globIgnores: ['**/pdf*'],
        // Only the font files Bangla and English need; the other alphabets stay online.
        globPatterns: [
          '**/*.{js,css,html,svg,png}',
          'assets/inter-latin-wght-*.woff2',
          'assets/hind-siliguri-bengali-*.woff2',
        ],
      },
      manifest: {
        name: 'Class-e Ja!',
        short_name: 'Class-e Ja!',
        lang: 'bn',
        start_url: '/',
        display: 'standalone',
        background_color: '#FAFAF9',
        theme_color: '#4F46E5',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  test: {
    name: 'app',
    include: ['test/**/*.test.ts'],
  },
});
