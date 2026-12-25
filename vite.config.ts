import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
          qr: ['qrcode', 'jsqr'],
          ui: ['motion', 'lucide-react', 'canvas-confetti', 'cobe'],
        },
      },
    },
  },
});
