import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const appUrl = process.env.APP_URL ?? '';
  const previewHost = URL.canParse(appUrl) ? new URL(appUrl).hostname : '';
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: previewHost ? [previewHost] : [],
      // Hosted previews can pause file watching while keeping the Vite client connected.
      watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
    },
  };
});
