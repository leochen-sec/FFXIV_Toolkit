import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173 },
  // 每次建置的識別碼：加在資料 JSON 網址後面，避免瀏覽器拿舊版資料配新版程式
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
});
