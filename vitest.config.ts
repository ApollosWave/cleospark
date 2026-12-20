import { resolve } from 'node:path';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte({ hot: false })],
  resolve: {
    alias: {
      $lib: resolve(import.meta.dirname, 'src/lib'),
      '$app/paths': resolve(import.meta.dirname, 'tests/stubs/app-paths.ts'),
      '$app/navigation': resolve(import.meta.dirname, 'tests/stubs/app-navigation.ts')
    },
    conditions: ['browser', 'svelte']
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node'
  }
});
