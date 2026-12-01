import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  // 配布は1枚の HTML にまとめる(GitHub Pages に置く)。
  plugins: [react(), viteSingleFile()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
