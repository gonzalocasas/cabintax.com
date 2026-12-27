import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://cabintax.com',
  output: 'static',
  outDir: process.env.CABINTAX_RELEASE === 'true' ? './dist-release/' : './dist/',
  build: { inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  trailingSlash: 'always',
  vite: {
    // The site's Content Security Policy only permits external scripts.
    build: { assetsInlineLimit: 0 },
    server: {
      fs: {
        deny: ['**/.private/**', '**/.wrangler/**', '**/Photos-1-001/**', '**/CABINTAX_HANDOFF.md', '**/.git/**', '**/.env*', '**/*.pem'],
      },
    },
  },
});
