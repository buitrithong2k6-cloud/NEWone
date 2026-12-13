import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setupStorage.ts'],
    include: ['src/**/__tests__/**/*.test.ts'],
  },
});
