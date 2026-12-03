import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // 相対パスにしておくと、GitHub Pages のリポジトリ名に関係なく動く
  base: './',
  plugins: [react()],
});
