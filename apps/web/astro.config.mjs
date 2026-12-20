import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

const { SITE_URL } = loadEnv(process.env.NODE_ENV ?? '', import.meta.dirname, '');

export default defineConfig({
  ...(SITE_URL ? { site: SITE_URL } : {}),
  // Matches how Cloudflare Pages serves these files, so links never redirect.
  trailingSlash: 'ignore',
  build: { format: 'preserve', inlineStylesheets: 'always' },
  i18n: {
    locales: ['bn', 'en'],
    defaultLocale: 'bn',
  },
});
