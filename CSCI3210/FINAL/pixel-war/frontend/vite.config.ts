import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_');
  const backend = env.VITE_SUPABASE_URL?.trim();
  if (backend) {
    const url = new URL(backend);
    if (url.protocol !== 'https:' && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      throw new Error('VITE_SUPABASE_URL must use HTTPS.');
    }
  }
  return {
    base: command === 'build' ? '/CSCI3210/FINAL/' : '/',
    plugins: [react()],
    build: {
      rollupOptions: {
        input: ['index.html', 'settings/index.html']
          .map(page => fileURLToPath(new URL(page, import.meta.url))),
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
    },
  };
});
