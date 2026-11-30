import { defineConfig } from 'vitest/config';

// いまの src/data/ での検査だけを走らせる設定である(npm run test:live)。
export default defineConfig({
  test: {
    include: ['tests/live/**/*.test.ts'],
  },
});
