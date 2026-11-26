import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const envDir = path.resolve(currentDirectory, '../server');
  // Load full environment in Node server context to read server ports and proxy targets
  const serverEnv = loadEnv(mode, envDir, '');
  // Load exclusively VITE_ prefixed environment variables for frontend client bundle
  const clientEnv = loadEnv(mode, envDir, 'VITE_');

  const clientPort = Number(serverEnv.CLIENT_PORT) || 5173;
  const backendPort = Number(serverEnv.PORT) || 5000;

  return {
    envDir,
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(currentDirectory, './src'),
      },
    },
    server: {
      port: clientPort,
      proxy: {
        '/api': {
          target: `http://localhost:${backendPort}`,
          changeOrigin: true,
        },
        '/socket.io': {
          target: `http://localhost:${backendPort}`,
          ws: true,
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('recharts')) return 'vendor-charts';
              if (id.includes('@dnd-kit')) return 'vendor-dnd';
              if (id.includes('lucide-react')) return 'vendor-icons';
              if (id.includes('react') || id.includes('redux')) return 'vendor-core';
            }
          },
        },
      },
      chunkSizeWarningLimit: 800,
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
    },
  };
});
