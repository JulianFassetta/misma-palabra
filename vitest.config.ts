import { defineConfig } from 'vitest/config';

// Aparte de vite.config.ts: los tests de la lógica pura no necesitan Svelte ni el plugin de Cloudflare.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
