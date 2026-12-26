import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
// 앱 묶음의 화면 — 상대 주소(base './')로 빌드해 ium-app://calendar/desktop/dist/ 아래에서 그대로 열린다(memo-test 와 같은 설정).
export default defineConfig({base: './', plugins: [react()], publicDir: false,
  build: {outDir: process.env.OUT_DIR || 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000}});
