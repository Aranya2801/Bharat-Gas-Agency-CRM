/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // relative paths, so the same build works on GitHub Pages under /Bharat-Gas-Agency-CRM/
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // jspdf is ~800 kB but only loads when someone downloads an invoice
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        // keep the heavy libraries out of the main bundle so the login page loads fast
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](jspdf|jspdf-autotable|html2canvas|dompurify|canvg)[\\/]/.test(id)) return 'pdf';
          if (/[\\/](recharts|d3-[a-z]+|victory-vendor)[\\/]/.test(id)) return 'charts';
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'vendor';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
