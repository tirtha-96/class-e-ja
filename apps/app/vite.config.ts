import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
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
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  test: {
    name: 'app',
    include: ['test/**/*.test.ts'],
  },
});
