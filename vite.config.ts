import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/QR-Bank/',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
