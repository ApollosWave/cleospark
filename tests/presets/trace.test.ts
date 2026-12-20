// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount } from 'svelte';
import type { Snippet } from 'svelte';
import { createServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';

import {
  formatDurationMs,
  layoutTrace,
  renderTraceWaterfall,
  TRACE_KIND_COLORS,
  traceSpanColor,
  type TraceLayoutRow,
  type TraceSpan
} from '../../src/lib/trace/index.js';
import TraceWaterfall from '../../src/lib/svelte/charts/TraceWaterfall.svelte';

const sampleTrace: TraceSpan[] = [
  { id: 'req', label: 'GET /orders', kind: 'http_server', startMs: 10, durationMs: 10, status: 200 },
  {
    id: 'db1',
    parentId: 'req',
    label: 'SELECT orders',
    kind: 'db',
    startMs: 11,
    durationMs: 2.5,
    status: 'ok',
    meta: 'SELECT id, total FROM orders WHERE account_id = 42'
  },
  { id: 'view', parentId: 'req', label: 'render index', kind: 'view', startMs: 14, durationMs: 5, status: 200 },
  { id: 'job', parentId: 'db1', label: 'enqueue digest', kind: 'queue', startMs: 12, durationMs: 1, status: 'queued' },
  { id: 'err', parentId: 'view', label: 'format price', kind: 'error', startMs: 15, durationMs: 0.5, status: 'error' }
];

describe('layoutTrace ordering, cycle guard, and math invariants', () => {
  // Failure mode: DFS loses parent-child hierarchy or drops orphan spans whose parentId is missing.
  it('orders spans depth-first from parentId and promotes orphan spans to depth 0', () => {
    const spans: TraceSpan[] = [
      { id: 'orphan', parentId: 'missing-parent', label: 'Orphan', startMs: 12, durationMs: 2 },
      { id: 'child-b', parentId: 'root', label: 'Child B', startMs: 15, durationMs: 3 },
      { id: 'root', label: 'Root', startMs: 10, durationMs: 10 },
      { id: 'grand', parentId: 'child-a', label: 'Grandchild', startMs: 11.5, durationMs: 1 },
      { id: 'child-a', parentId: 'root', label: 'Child A', startMs: 11, durationMs: 3 }
    ];

    const layout = layoutTrace(spans);
    expect(layout.minStartMs).toBe(10);
    expect(layout.totalMs).toBe(10);
    expect(layout.rows.map((r) => [r.span.id, r.depth, r.hasChildren])).toEqual([
      ['root', 0, true],
      ['child-a', 1, true],
      ['grand', 2, false],
      ['child-b', 1, false],
      ['orphan', 0, false]
    ]);
    expect(layout.rows[0].leftPct).toBeCloseTo(0, 6);
    expect(layout.rows[0].widthPct).toBeCloseTo(100, 6);
    expect(layout.rows[1].offsetMs).toBeCloseTo(1, 6);
    expect(layout.rows[1].leftPct).toBeCloseTo(10, 6);
  });

  // Failure mode: parent-child cycles or self-loops cause infinite recursion or drop cyclic spans.
  it('terminates on A->B->A and self-loop A->A cycles and emits every span once', () => {
    const cycle: TraceSpan[] = [
      { id: 'a', parentId: 'b', label: 'Span A', startMs: 0, durationMs: 5 },
      { id: 'b', parentId: 'a', label: 'Span B', startMs: 1, durationMs: 4 },
      { id: 'self', parentId: 'self', label: 'Self', startMs: 2, durationMs: 2 }
    ];

    const layout = layoutTrace(cycle);
    expect(layout.rows).toHaveLength(3);
    const ids = layout.rows.map((r) => r.span.id);
    expect(new Set(ids)).toEqual(new Set(['a', 'b', 'self']));
    expect(layout.rows.find((r) => r.span.id === 'a')?.hasChildren).toBe(true);
    expect(layout.rows.find((r) => r.span.id === 'b')?.hasChildren).toBe(false);
    expect(layout.rows.find((r) => r.span.id === 'self')?.hasChildren).toBe(false);
  });

  // Failure mode: dividing by zero totalMs yields NaN/Infinity; negative durationMs yields negative bar width.
  it('returns zero pct without NaN/Infinity on zero totalMs and clamps negative durations to 0', () => {
    const zeroSingle = layoutTrace([{ id: 'z', label: 'Zero', startMs: 5, durationMs: 0 }]);
    expect(zeroSingle.totalMs).toBe(0);
    expect(zeroSingle.rows[0].leftPct).toBe(0);
    expect(zeroSingle.rows[0].widthPct).toBe(0);
    expect(Number.isFinite(zeroSingle.rows[0].leftPct)).toBe(true);
    expect(Number.isFinite(zeroSingle.rows[0].widthPct)).toBe(true);

    const zeroOverride = layoutTrace(sampleTrace, { totalMs: 0 });
    for (const row of zeroOverride.rows) {
      expect(row.leftPct).toBe(0);
      expect(row.widthPct).toBe(0);
    }

    const neg = layoutTrace([
      { id: 'ok', label: 'OK', startMs: 0, durationMs: 10 },
      { id: 'bad', parentId: 'ok', label: 'Neg', startMs: 2, durationMs: -5 }
    ]);
    const badRow = neg.rows.find((r) => r.span.id === 'bad')!;
    expect(badRow.widthPct).toBe(0);
    expect(formatDurationMs(-5)).toBe('0.00ms');
    expect(formatDurationMs(8.09)).toBe('8.09ms');
    expect(formatDurationMs(0.57)).toBe('0.57ms');
  });

  // Failure mode: kind palette maps wrong defaults or fails to sanitize untrusted caller color values.
  it('maps default kinds to theme tokens and sanitizes custom colors', () => {
    expect(traceSpanColor({ id: '1', label: 'h', kind: 'http', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-1, #13acf0)'
    );
    expect(traceSpanColor({ id: '2', label: 'hs', kind: 'http_server', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-1, #13acf0)'
    );
    expect(traceSpanColor({ id: '3', label: 'd', kind: 'db', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-2, #10b981)'
    );
    expect(traceSpanColor({ id: '4', label: 'v', kind: 'view', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-3, #0d9488)'
    );
    expect(traceSpanColor({ id: '5', label: 'i', kind: 'internal', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-8, #475569)'
    );
    expect(traceSpanColor({ id: '6', label: 'q', kind: 'queue', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-warn, #f59e0b)'
    );
    expect(traceSpanColor({ id: '7', label: 'e', kind: 'error', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-poor, #c93b3b)'
    );
    expect(traceSpanColor({ id: '8', label: 'x', kind: 'db', startMs: 0, durationMs: 1, color: 'red;url(x)' })).toBe(
      TRACE_KIND_COLORS.db
    );
    expect(traceSpanColor({ id: '9', label: 'p', kind: '__proto__', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-8, #475569)'
    );
  });
});

describe('renderTraceWaterfall & TraceWaterfall SSR/XSS and interactive DOM', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: untrusted label/meta/color/status inject script, attributes, or CSS rules in HTML or SSR output.
  it('escapes XSS payloads in renderTraceWaterfall and SSR TraceWaterfall without svg/canvas', async () => {
    const evil: TraceSpan[] = [
      {
        id: 's" onclick="evil',
        label: '<script>alert(1)</script>',
        kind: 'db" onmouseover="x',
        startMs: 0,
        durationMs: 8.09,
        color: 'red;background:url(javascript:1)',
        status: '<img src=x onerror=1>',
        meta: 'SELECT * FROM t WHERE x = "<svg onload=1>"'
      }
    ];

    const html = renderTraceWaterfall(evil, { showDetails: true, ariaLabel: 'Trace" autofocus="1' });
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('url(');
    expect(html).not.toContain(' onclick="');
    expect(html).not.toContain(' onmouseover="');
    expect(html).not.toContain(' autofocus="');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=1&gt;');
    expect(html).toContain('&lt;svg onload=1&gt;');
    expect(html).toContain('8.09ms');
    expect(html).toContain('class="cs-trace-duration"');

    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const svelteServer = await server.ssrLoadModule('svelte/server');
      const chartMod = await server.ssrLoadModule('/src/lib/svelte/charts/TraceWaterfall.svelte');
      const { body } = svelteServer.render(chartMod.default, { props: { spans: evil, showDetails: true } });
      expect(body).not.toContain('<svg');
      expect(body).not.toContain('<canvas');
      expect(body).not.toContain('<script>');
      expect(body).not.toContain('<img');
      expect(body).not.toContain('url(');
      expect(body).toContain('&lt;script>alert(1)&lt;/script>');
      expect(body).toContain('&lt;img src=x onerror=1>');
      expect(body).toContain('8.09ms');

      const empty = ((renderer: { push: (chunk: string) => void }) => {
        renderer.push('<div class="custom-empty">No spans</div>');
      }) as unknown as Snippet;
      const details = ((renderer: { push: (chunk: string) => void }, row: TraceLayoutRow) => {
        renderer.push(`<div class="custom-detail">${row.span.id}</div>`);
      }) as unknown as Snippet<[TraceLayoutRow]>;
      expect(svelteServer.render(chartMod.default, { props: { spans: [], empty } }).body).toContain('custom-empty');
      expect(
        svelteServer.render(chartMod.default, { props: { spans: sampleTrace, showDetails: true, details } }).body
      ).toContain('custom-detail');
    } finally {
      await server.close();
    }
  });

  // Failure mode: collapsible parent leaves descendants visible or clicking/focusing fails to portal/cleanup tooltip.
  it('collapses descendants, updates activeId, portals tooltip with theme vars, and cleans up on unmount', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(TraceWaterfall, {
      target: host,
      props: { spans: sampleTrace, showDetails: true, collapsible: true }
    });
    flushSync();

    expect(host.querySelector('svg')).toBeNull();
    expect(host.querySelector('canvas')).toBeNull();
    expect(host.querySelectorAll('.cs-trace-row')).toHaveLength(5);

    const dbToggle = host.querySelector<HTMLButtonElement>('[data-span-id="db1"] .cs-trace-toggle')!;
    expect(dbToggle.getAttribute('aria-expanded')).toBe('true');
    dbToggle.click();
    flushSync();
    expect(dbToggle.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelectorAll('.cs-trace-row')).toHaveLength(4);
    expect(host.querySelector('.cs-trace-row[data-span-id="job"]')).toBeNull();

    const reqToggle = host.querySelector<HTMLButtonElement>('[data-span-id="req"] .cs-trace-toggle')!;
    reqToggle.click();
    flushSync();
    expect(host.querySelectorAll('.cs-trace-row')).toHaveLength(1);

    reqToggle.click();
    flushSync();
    expect(host.querySelectorAll('.cs-trace-row')).toHaveLength(4);

    host.querySelector<HTMLElement>('.cs-root')!.style.setProperty('--cs-tooltip-bg', '#111827');
    const viewBtn = host.querySelector<HTMLButtonElement>('button.cs-trace-select[data-span-id="view"]')!;
    viewBtn.click();
    flushSync();
    expect(viewBtn.getAttribute('aria-pressed')).toBe('true');

    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip).not.toBeNull();
    expect(tip?.parentElement).toBe(document.body);
    expect(host.querySelector('[role="tooltip"]')).toBeNull();
    expect(tip?.textContent).toContain('render index');
    expect(tip?.textContent).toContain('5.00ms');
    expect(tip?.style.getPropertyValue('--cs-tooltip-bg')).toBe('#111827');

    const dbBtn = host.querySelector<HTMLButtonElement>('button.cs-trace-select[data-span-id="db1"]')!;
    dbBtn.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    flushSync();
    expect(dbBtn.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('SELECT orders');

    unmount(handle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: loading state renders stale rows instead of aria-busy loading indicator.
  it('renders loading state with aria-busy and no rows', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(TraceWaterfall, {
      target: host,
      props: { spans: sampleTrace, loading: true }
    });
    flushSync();

    expect(host.querySelector('.cs-root')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelectorAll('.cs-trace-row')).toHaveLength(0);
    unmount(handle);
  });

  // Failure mode: SQL meta stays permanently truncated on click or non-meta rows expose bogus expand buttons.
  it('toggles full inline SQL expansion when clicking a Span Details row with meta and aligns root 100% bar', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(TraceWaterfall, {
      target: host,
      props: { spans: sampleTrace, showDetails: true, collapsible: true }
    });
    flushSync();

    const rootBar = host.querySelector('.cs-trace-row[data-span-id="req"] .cs-trace-bar') as HTMLElement;
    expect(rootBar.style.left).toBe('0%');
    expect(rootBar.style.width).toBe('100%');
    expect(host.querySelector('.cs-trace-axis')?.textContent).toContain('10.00ms');

    const dbBtn = host.querySelector<HTMLButtonElement>('.cs-trace-detail-trigger[data-detail-id="db1"]');
    expect(dbBtn).not.toBeNull();
    expect(dbBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.cs-trace-detail-trigger[data-detail-id="req"]')).toBeNull();

    const dbMeta = dbBtn?.querySelector('.cs-trace-meta');
    expect(dbMeta?.classList.contains('is-expanded')).toBe(false);

    dbBtn?.click();
    flushSync();
    expect(dbBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(dbMeta?.classList.contains('is-expanded')).toBe(true);
    expect(dbMeta?.textContent?.trim()).toBe('SELECT id, total FROM orders WHERE account_id = 42');

    dbBtn?.click();
    flushSync();
    expect(dbBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(dbMeta?.classList.contains('is-expanded')).toBe(false);
    unmount(handle);
  });
});
