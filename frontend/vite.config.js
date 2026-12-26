import { defineConfig } from 'vite';

export default defineConfig({
  // `npm run dev:server` talks to the Express app through this proxy.
  server: { proxy: { '/api': 'http://localhost:3000' } },
  build: { target: 'es2022', rolldownOptions: { input: ['index.html', 'privacy.html'] } },
});
