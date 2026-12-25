import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer } from 'vite';
import { describe, expect, it } from 'vitest';

import benchmarksData from '../../src/routes/benchmarks-data.json';

describe('Benchmarks metadata and runtime reporting', () => {
  // Failure mode: Bun spoofs process.version as Node v26.x, causing benchmarks-data.json to report Node instead of Bun.
  it('detectRuntime prefers Bun over spoofed Node process.version and falls back to Node', async () => {
    const modPath = '../../scripts/check-size.mjs';
    const { detectRuntime } = (await import(/* @vite-ignore */ modPath)) as {
      detectRuntime: (versions?: Record<string, string | undefined>, nodeVersion?: string) => string;
    };

    expect(detectRuntime({ bun: '1.5.0', node: '26.12.1' }, 'v26.12.1')).toBe('Bun 1.5.0');
    expect(detectRuntime({ node: '22.14.0' }, 'v22.14.0')).toBe('Node v22.14.0');
    expect(benchmarksData.environment.runtime).toMatch(/^Bun \d+\.\d+/);
    expect('node' in benchmarksData.environment).toBe(false);
  });

  // Failure mode: Benchmarks.svelte regresses to stale npm/Node labels or drops the recorded Bun runtime string.
  it('renders Bun runtime and bun commands in Benchmarks.svelte with no stale npm or Node labels', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const { render } = (await server.ssrLoadModule('svelte/server')) as {
        render: (comp: unknown) => { body: string };
      };
      const mod = await server.ssrLoadModule('/src/routes/Benchmarks.svelte');
      const { body } = render(mod.default);

      expect(body).toContain(benchmarksData.environment.runtime);
      expect(body).toContain('bun run size:write');
      expect(body).toContain('bun run bench');
      expect(body).not.toContain('npm run');
      expect(body).not.toContain('Node <code>');
      expect(body).not.toContain('Live numbers from this build');
    } finally {
      await server.close();
    }
  });
});
