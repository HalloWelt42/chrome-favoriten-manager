import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __WEB__: 'false', __DEV_BUILD__: 'false', __APP_VERSION__: '"test"' },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60000
  }
});
