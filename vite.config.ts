import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// Un solo `pnpm dev` levanta la página y el Worker con las salas (en workerd, como en producción).
// Puertos fijos para no chocar con el 5173 de otros proyectos.
export default defineConfig({
  plugins: [svelte(), cloudflare()],
  server: { port: 5180 },
  preview: { port: 5181 },
});
