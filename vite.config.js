import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 允许 Vite 在构建时同时识别 VITE_ 和 SUPABASE_ 前缀的环境变量
  envPrefix: ['VITE_', 'SUPABASE_'],
});
