import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['../tests/unit/**/*.test.ts', '../tests/integration/**/*.test.ts'],
    testTimeout: 15000
  },
  resolve: {
    alias: {
      '@backend': path.resolve(__dirname, 'src')
    }
  }
});
