import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const remotePreview = process.env.READER_REMOTE_PREVIEW === '1';

export default defineConfig({
  plugins: [
    react(),
    ...(remotePreview
      ? [{
          name: 'reader-remote-preview-csp',
          transformIndexHtml(html: string) {
            return html.replace(
              /<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*>/i,
              '<meta http-equiv="Content-Security-Policy" content="default-src \'self\' blob: data:; script-src \'self\' \'unsafe-inline\' \'unsafe-eval\' blob:; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; object-src \'self\'; connect-src \'self\' ws: wss:; font-src \'self\' data:; base-uri \'none\'; form-action \'self\'" />'
            );
          }
        }]
      : [])
  ],
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true
  },
  server: {
    host: remotePreview ? true : '127.0.0.1',
    port: 4311,
    strictPort: true,
    ...(remotePreview ? { allowedHosts: true as const } : {}),
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4312',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (request) => {
            if (request.getHeader('origin')) request.setHeader('origin', 'http://127.0.0.1:4312');
            if (remotePreview && request.getHeader('sec-fetch-site')) {
              request.setHeader('sec-fetch-site', 'same-origin');
            }
          });
        }
      }
    }
  }
});
