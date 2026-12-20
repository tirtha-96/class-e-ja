import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.toml' },
      // Vitest itself needs Node APIs inside the test Worker. Production does not.
      miniflare: {
        compatibilityFlags: ['nodejs_compat'],
        bindings: { MIGRATIONS: await readD1Migrations(`${import.meta.dirname}/migrations`) },
      },
    }),
  ],
  test: { name: 'api', include: ['test/**/*.test.ts'] },
});
