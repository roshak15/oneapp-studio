import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: command === 'build'
    ? {
        alias: {
          'html2pdf.js': 'html2pdf.js/src/index.js',
        },
      }
    : undefined,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) {
            return 'vendor-react';
          }
          if (!id.includes('node_modules')) return;

          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('/node_modules/zustand/') ||
            id.includes('/node_modules/react-router')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/node_modules/firebase/') || id.includes('/node_modules/@firebase/')) {
            return 'vendor-firebase';
          }
          if (id.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('/node_modules/@dnd-kit/')) {
            return 'vendor-dndkit';
          }
          if (id.includes('/node_modules/qrcode/')) {
            return 'vendor-qrcode';
          }
          if (id.includes('/node_modules/zod/')) {
            return 'vendor-zod';
          }
          if (id.includes('/node_modules/jspdf/')) {
            return 'vendor-jspdf';
          }
          if (id.includes('/node_modules/html2canvas/')) {
            return 'vendor-html2canvas';
          }
          if (id.includes('/node_modules/d3') || id.includes('/node_modules/@types/d3')) {
            return 'vendor-d3';
          }
          if (id.includes('/node_modules/dagre') || id.includes('/node_modules/@dagrejs/')) {
            return 'vendor-dagre';
          }
          if (id.includes('/node_modules/es-toolkit/')) {
            return 'vendor-es-toolkit';
          }
          if (
            id.includes('/node_modules/dayjs/') ||
            id.includes('/node_modules/dompurify/') ||
            id.includes('/node_modules/katex/') ||
            id.includes('/node_modules/khroma/') ||
            id.includes('/node_modules/stylis/') ||
            id.includes('/node_modules/@braintree/sanitize-url/') ||
            id.includes('/node_modules/cytoscape') ||
            id.includes('/node_modules/roughjs/') ||
            id.includes('/node_modules/elkjs/')
          ) {
            return 'vendor-mermaid-utils';
          }
        },
      },
    },
  },
  server: {
    port: 3000,
    host: true,
  },
}));
