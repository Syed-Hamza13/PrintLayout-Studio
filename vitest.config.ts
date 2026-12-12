import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const sharedSrc = fileURLToPath(new URL('./shared/src/index.ts', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@printlayout/shared': sharedSrc,
    },
  },
  test: {
    environment: 'node',
    include: ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts'],
    globals: false,
    testTimeout: 30000,
  },
});
