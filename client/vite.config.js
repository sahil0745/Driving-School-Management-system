import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';

// The browser only ever talks to its own origin, so the session cookie stays first-party.
const proxy = { '/api': { target: process.env.API_PROXY ?? 'http://127.0.0.1:4000' } };
// `npm run preview` serves the build with the same security headers as the live site.
const hosting = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const headers = Object.fromEntries(hosting.headers[0].headers.map((h) => [h.key, h.value]));
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Every icon in one small file, instead of a separate request for each.
  build: { rollupOptions: { output: { manualChunks: (id) => (id.includes('/lucide-react/') ? 'icons' : undefined) } } },
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy, headers },
});
