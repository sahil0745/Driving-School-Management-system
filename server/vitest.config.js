import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { globalSetup: './tests/global-setup.js', setupFiles: './tests/setup.js', testTimeout: 30_000, hookTimeout: 60_000, pool: 'forks', maxWorkers: 4 },
});
