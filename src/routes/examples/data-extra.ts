import type { LineageData } from '$lib/core/lineage.js';
import type { TreemapNodeInput } from '$lib/core/treemap.js';
import type { CohortRecord as PopulationRecord } from '$lib/svelte/charts/CohortPyramid.svelte';

const YEARS = Array.from({ length: 19 }, (_, i) => 1950 + i * 5);
const AGES = Array.from({ length: 19 }, (_, i) => i * 5);

export const populationRecords: ReadonlyArray<PopulationRecord> = YEARS.flatMap((year) =>
  AGES.map((age) => {
    const birthYear = year - age;
    const boom = Math.exp(-Math.pow((birthYear - 1958) / 14, 2)) * 4.4e6;
    const echo = Math.exp(-Math.pow((birthYear - 1989) / 11, 2)) * 3.1e6;
    const base = 7.4e6 + (birthYear - 1900) * 2.2e4;
    const survival = age < 55 ? 1 : Math.max(0.05, 1 - Math.pow((age - 55) / 42, 1.75));
    const total = Math.max(2.5e5, (base + boom + echo) * survival);
    const ratioA = age > 65 ? 0.44 : 0.51;
    const groupA = Math.round(total * ratioA);
    const groupB = Math.round(total * (1 - ratioA));
    return { year, age, groupA, groupB };
  })
);

export const diskTreemapData: TreemapNodeInput = {
  id: 'home',
  label: '/home/dev',
  children: [
    {
      id: 'src',
      label: 'src',
      color: '#13acf0',
      children: [
        {
          id: 'workspace',
          label: 'workspace',
          children: [
            { id: 'api-server', label: 'api-server', value: 48 },
            { id: 'web-app', label: 'web-app', value: 36 },
            { id: 'packages', label: 'packages', value: 24 }
          ]
        },
        {
          id: 'builds',
          label: 'builds',
          children: [
            { id: 'target-release', label: 'target/release', value: 54, hatched: true },
            { id: 'node-modules', label: 'node_modules', value: 32, hatched: true },
            { id: 'dist-cache', label: '.turbo-cache', value: 18, hatched: true }
          ]
        }
      ]
    },
    {
      id: 'cache',
      label: '.cache',
      color: '#f59e0b',
      children: [
        {
          id: 'cargo-reg',
          label: 'cargo',
          children: [
            { id: 'crates', label: 'crates', value: 42, hatched: true },
            { id: 'index', label: 'index', value: 14, hatched: true }
          ]
        },
        {
          id: 'pnpm-store',
          label: 'pnpm-store',
          children: [
            { id: 'store-obj', label: 'objects', value: 38, hatched: true },
            { id: 'store-meta', label: 'metadata', value: 11, hatched: true }
          ]
        },
        { id: 'docker-layers', label: 'container-layers', value: 29, hatched: true }
      ]
    },
    {
      id: 'toolchains',
      label: 'toolchains',
      color: '#10b981',
      children: [
        { id: 'rustup', label: 'rustup', value: 44 },
        { id: 'node-vers', label: 'node-versions', value: 26 },
        { id: 'llvm-sdk', label: 'llvm-sdk', value: 22 },
        { id: 'go-cache', label: 'go-build', value: 15, hatched: true }
      ]
    },
    {
      id: 'media',
      label: 'media',
      color: '#2a6f97',
      children: [
        { id: 'recordings', label: 'recordings', value: 52 },
        { id: 'screenshots', label: 'screenshots', value: 24 },
        { id: 'exports', label: 'exports', value: 19 }
      ]
    },
    {
      id: 'databases',
      label: 'databases',
      color: '#0d9488',
      children: [
        { id: 'local-pg', label: 'postgres-data', value: 46 },
        { id: 'snapshots', label: 'snapshots', value: 28 },
        { id: 'fixtures', label: 'fixtures', value: 14 }
      ]
    }
  ]
};

export const treemapData: TreemapNodeInput = {
  id: 'revenue',
  label: 'Catalog Revenue',
  children: [
    {
      id: 'apparel',
      label: 'Apparel',
      color: '#13acf0',
      children: [
        { id: 'outerwear', label: 'Outerwear', value: 184200 },
        { id: 'knitwear', label: 'Knitwear', value: 132600 },
        { id: 'tees', label: 'Core Tees', value: 98400 },
        { id: 'denim', label: 'Denim', value: 76200 }
      ]
    },
    {
      id: 'footwear',
      label: 'Footwear',
      color: '#10b981',
      children: [
        { id: 'runners', label: 'Runners', value: 146800 },
        { id: 'boots', label: 'Boots', value: 94300 },
        { id: 'loafers', label: 'Loafers', value: 58900 }
      ]
    },
    {
      id: 'accessories',
      label: 'Accessories',
      color: '#0d9488',
      children: [
        { id: 'bags', label: 'Carry Bags', value: 112400 },
        { id: 'headwear', label: 'Headwear', value: 64200 },
        { id: 'socks', label: 'Socks', value: 41800 }
      ]
    },
    {
      id: 'home',
      label: 'Home Goods',
      color: '#2a6f97',
      children: [
        { id: 'ceramics', label: 'Ceramics', value: 82500 },
        { id: 'linens', label: 'Linens', value: 61300 },
        { id: 'lighting', label: 'Lighting', value: 44100 }
      ]
    },
    {
      id: 'digital',
      label: 'Digital & Gift',
      color: '#f59e0b',
      children: [
        { id: 'gift-cards', label: 'Gift Cards', value: 71900 },
        { id: 'memberships', label: 'Memberships', value: 49200 }
      ]
    }
  ]
};

export const lineageData: LineageData = {
  stages: [
    { id: 'base', label: 'BASE' },
    { id: 'build', label: 'BUILD / SCALE' },
    { id: 'eval', label: 'VALIDATION' },
    { id: 'canary', label: 'CANARY' },
    { id: 'prod', label: 'PRODUCTION' }
  ],
  nodes: [
    { id: 'b1', stage: 'base', title: 'v2.0 Core Baseline', subtitle: 'commit 8a4f2c · clean', status: 'historical' },
    {
      id: 'b2',
      stage: 'base',
      title: 'v2.1 Engine Parent',
      subtitle: 'commit 91d7e0 · 14.2 ms p95',
      status: 'winner'
    },
    { id: 's1', stage: 'build', title: '#201 Sharded Indexer', subtitle: 'p95 16.4 ms · 8 nodes', status: 'failed' },
    { id: 's2', stage: 'build', title: '#204 Zero-Copy Parser', subtitle: 'p95 11.8 ms · 16 nodes', status: 'winner' },
    { id: 's3', stage: 'build', title: '#207 Compact Cache v2', subtitle: 'p95 12.6 ms · 16 nodes', status: 'active' },
    {
      id: 's4',
      stage: 'build',
      title: '#209 Batch Compactor',
      subtitle: 'p95 15.1 ms · 8 nodes',
      status: 'historical'
    },
    { id: 'e1', stage: 'eval', title: 'Soak Test 24h (A)', subtitle: '0 errors · 99.98% SLA', status: 'winner' },
    { id: 'e2', stage: 'eval', title: 'Memory Stress Suite', subtitle: 'OOM at 4x load · halted', status: 'failed' },
    { id: 'e3', stage: 'eval', title: 'Cache Warmup Audit', subtitle: 'hit ratio 94.2% · live', status: 'active' },
    { id: 'e4', stage: 'eval', title: 'Replay Parity Check', subtitle: 'diff 0.00% · archived', status: 'historical' },
    { id: 'c1', stage: 'canary', title: 'Canary EU-West 10%', subtitle: 'PASS · 0.01% 5xx', status: 'winner' },
    { id: 'c2', stage: 'canary', title: 'Canary US-East 5%', subtitle: 'FAIL · timeout spike', status: 'failed' },
    { id: 'c3', stage: 'canary', title: 'Canary AP-South 10%', subtitle: 'ACTIVE · draining', status: 'active' },
    { id: 'p1', stage: 'prod', title: 'Prod Fleet v2.1.4', subtitle: 'LIVE · 100% traffic', status: 'winner' },
    { id: 'p2', stage: 'prod', title: 'Prod Rollback v2.1.2', subtitle: 'HALTED · superseded', status: 'failed' },
    { id: 'p3', stage: 'prod', title: 'Edge Cache Cluster', subtitle: 'LIVE · shadow read', status: 'active' }
  ],
  edges: [
    { source: 'b1', target: 's1', status: 'failed' },
    { source: 'b1', target: 's4', status: 'historical' },
    { source: 'b2', target: 's2', status: 'winner' },
    { source: 'b2', target: 's3', status: 'active' },
    { source: 'b2', target: 's4', status: 'historical' },
    { source: 's1', target: 'e2', status: 'failed' },
    { source: 's2', target: 'e1', status: 'winner' },
    { source: 's2', target: 'e2', status: 'failed' },
    { source: 's3', target: 'e3', status: 'active' },
    { source: 's4', target: 'e4', status: 'historical' },
    { source: 'e1', target: 'c1', status: 'winner' },
    { source: 'e1', target: 'c2', status: 'failed' },
    { source: 'e3', target: 'c3', status: 'active' },
    { source: 'e4', target: 'p2', status: 'historical' },
    { source: 'c1', target: 'p1', status: 'winner' },
    { source: 'c2', target: 'p2', status: 'failed' },
    { source: 'c3', target: 'p3', status: 'active' }
  ]
};
