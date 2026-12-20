// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import CardPreview from '../../src/routes/CardPreview.svelte';
import ExamplePage from '../../src/routes/examples/[slug]/+page.svelte';
import { load as loadExample } from '../../src/routes/examples/[slug]/+page.js';
import { EXAMPLE_GROUPS, EXAMPLES, type ExampleEntry, type ExampleSlug } from '../../src/routes/examples/catalog.js';
import { gotoCalls } from '../stubs/app-navigation.js';

const cleanups: Array<() => void> = [];
let origTemplateInnerHtml: PropertyDescriptor | undefined;
let origMatchMedia: typeof window.matchMedia | undefined;

// happy-dom 17.x strips bare <tr>/<td>/<th> inside <template>.innerHTML unless wrapped in <table>.
beforeAll(() => {
  origMatchMedia = window.matchMedia;
  window.matchMedia = ((query: string) =>
    ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    }) as MediaQueryList) as typeof window.matchMedia;

  origTemplateInnerHtml = Object.getOwnPropertyDescriptor(HTMLTemplateElement.prototype, 'innerHTML');
  if (!origTemplateInnerHtml?.set) return;
  const origSet = origTemplateInnerHtml.set;
  Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', {
    configurable: true,
    get: origTemplateInnerHtml.get,
    set(value: string) {
      if (typeof value === 'string') {
        const t = value.trimStart();
        if (t.startsWith('<tr')) {
          const wrapper = document.createElement('table');
          wrapper.innerHTML = `<tbody>${value}</tbody>`;
          this.content.replaceChildren(...wrapper.querySelector('tbody')!.childNodes);
          return;
        }
        if (t.startsWith('<td') || t.startsWith('<th')) {
          const wrapper = document.createElement('table');
          wrapper.innerHTML = `<tbody><tr>${value}</tr></tbody>`;
          this.content.replaceChildren(...wrapper.querySelector('tr')!.childNodes);
          return;
        }
      }
      origSet.call(this, value);
    }
  });
});

afterAll(() => {
  if (origMatchMedia) window.matchMedia = origMatchMedia;
  if (origTemplateInnerHtml) {
    Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', origTemplateInnerHtml);
  }
});

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

async function mountPattern(slug: ExampleSlug): Promise<HTMLDivElement> {
  const data = await loadExample({ params: { slug } });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const handle = mount(ExamplePage, { target: host, props: { data } });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

const bySlug = (entry: ExampleEntry) => `Showcase ${String(entry.num).padStart(2, '0')} (${entry.slug})`;
const demo = (host: ParentNode, name: string): HTMLElement => host.querySelector<HTMLElement>(`[data-demo="${name}"]`)!;
const clickBtn = (scope: ParentNode, text: string): void => {
  const btn = [...scope.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text));
  expect(btn, `Expected button containing "${text}"`).toBeDefined();
  btn!.click();
  flushSync();
};

const patternChecks: Record<ExampleSlug, (host: HTMLDivElement) => void> = {
  'seasonal-editorial': (h) => {
    expect(h.querySelectorAll('.ed-card').length).toBe(4);
    const titles = [
      'Retail Ecommerce GMV',
      'Global Grid Solar Output',
      'Cloud CDN Peak Traffic',
      'Airline Passenger Volume'
    ];
    for (const t of titles) expect(h.textContent).toContain(t);
    expect(h.querySelectorAll('.cs-grid-v').length).toBeGreaterThanOrEqual(16);
    expect(h.querySelectorAll('.cs-grid-h.cs-grid-d').length).toBeGreaterThanOrEqual(20);
  },
  'cohort-pyramid': (h) => {
    const yr = h.querySelector<HTMLElement>('[data-year]')!;
    expect(yr.getAttribute('data-year')).toBe('2030');
    const prev = h.querySelector<HTMLButtonElement>('[data-action="prev-year"]')!;
    const next = h.querySelector<HTMLButtonElement>('[data-action="next-year"]')!;
    expect([prev.disabled, next.disabled]).toEqual([false, false]);
    prev.click();
    flushSync();
    expect(yr.getAttribute('data-year')).toBe('2025');
  },
  'spaghetti-highlight': (h) => {
    expect(h.querySelectorAll('.cs-spaghetti-line').length).toBe(180);
    const input = h.querySelector<HTMLInputElement>('.sp-filter')!;
    input.value = 'Swit';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(h.querySelectorAll('.cs-spaghetti-line').length).toBe(1);
  },
  'zoomable-treemap': (h) => {
    const tiles = h.querySelectorAll<HTMLElement>('[data-node-id]');
    expect(tiles.length).toBeGreaterThan(3);
    tiles[0].click();
    flushSync();
    expect(h.querySelectorAll('.cs-treemap-crumb').length).toBeGreaterThanOrEqual(2);
  },
  'dual-y-combo': (h) => {
    const c1 = demo(h, 'dual-y-zones');
    expect(c1.querySelector('.cs-ro')).toBeNull();
    expect(c1.querySelectorAll('.cs-axis-y-right .cs-tick-y').length).toBe(6);
    const zones = [...c1.querySelectorAll<HTMLElement>('.cs-zone')];
    expect(zones).toHaveLength(2);
    expect(parseFloat(zones[0].style.left)).toBe(0);
    expect(parseFloat(zones[1].style.left) + parseFloat(zones[1].style.width)).toBeCloseTo(100, 1);
    const leftTicks = [...c1.querySelectorAll('.cs-axis-y-left .cs-tick-y')].map((e) => e.textContent);
    const lineD = c1.querySelector('path.cs-line')?.getAttribute('d');
    clickBtn(c1, 'Sessions');
    expect([...c1.querySelectorAll('.cs-axis-y-left .cs-tick-y')].map((e) => e.textContent)).toEqual(leftTicks);
    expect(c1.querySelector('path.cs-line')?.getAttribute('d')).toBe(lineD);
    clickBtn(c1, 'Sessions');
    const firstBefore = c1.querySelector('rect.cs-bar')?.getAttribute('height');
    clickBtn(c1, 'Mobile');
    expect(c1.querySelector('rect.cs-bar')?.getAttribute('height')).not.toBe(firstBefore);
    clickBtn(c1, '380px drawer');
    expect(c1.querySelector('.drawer-box')).not.toBeNull();
    const drawerXTicks = c1.querySelectorAll('.cs-axis-x .cs-tick-x').length;
    expect(drawerXTicks).toBeGreaterThanOrEqual(2);
    expect(drawerXTicks).toBeLessThanOrEqual(5);

    const c2 = demo(h, 'percentile-history');
    expect(c2.querySelectorAll('path.cs-line').length).toBe(4);
    expect(c2.querySelectorAll('rect.cs-bar').length).toBe(14);

    const c3 = demo(h, 'threshold-histogram');
    const fills = new Set([...c3.querySelectorAll('rect.cs-combo-bar')].map((r) => r.getAttribute('fill')));
    expect(fills.size).toBeGreaterThanOrEqual(3);

    const c4 = demo(h, 'telemetry-monitor');
    expect(c4.querySelector('[data-theme="dark"]')).toBeNull();
    expect(c4.querySelector('.cs-stats')?.textContent).toContain('latest');
    expect(c4.textContent).toContain('no measured value');
    expect(c4.querySelectorAll('.cs-annotation-v').length).toBe(3);
  },
  'stacked-spline-area': (h) => {
    const c1 = demo(h, 'stacked-area');
    const areas = [...c1.querySelectorAll('path.cs-stacked-area')];
    expect(areas.length).toBe(3);
    expect(c1.querySelectorAll('path.cs-stacked-line').length).toBe(3);
    expect(areas.every((p) => Number(p.getAttribute('fill-opacity')) <= 0.3)).toBe(true);
    expect(c1.querySelectorAll('.cs-grid-h').length).toBe(6);
    expect(c1.querySelector('.cs-ro')).toBeNull();
    expect(c1.textContent).toContain('0.4s budget');

    const c2 = demo(h, 'annotations-diverging');
    expect(c2.querySelector('path.cs-diverging-pos')).not.toBeNull();
    expect(c2.querySelector('path.cs-diverging-neg')).not.toBeNull();

    const c3 = demo(h, 'waterfall-track');
    const totalBars = [...c3.querySelectorAll('rect.cs-bar[data-total="true"]')];
    expect(totalBars.length).toBe(2);
    expect(totalBars.every((r) => r.getAttribute('fill') === 'var(--cs-series-8, #475569)')).toBe(true);
    expect(c3.querySelectorAll('.cs-track-row').length).toBe(4);
  },
  'tooltips-live': (h) => {
    const c1 = demo(h, 'tooltips-pair');
    expect(c1.querySelector('.cs-mh-value')?.textContent).toBe('$111,500');
    const c1Trigger = c1.querySelector<HTMLButtonElement>('.cs-mh-trigger')!;
    c1Trigger.dispatchEvent(new Event('pointerenter'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('unit_price * quantity');
    c1Trigger.dispatchEvent(new Event('pointerleave'));
    flushSync();
    const btns = [...c1.querySelectorAll<HTMLButtonElement>('.shape-legend .sl-btn')];
    expect(btns.length).toBe(3);
    expect(btns[0].getAttribute('aria-pressed')).toBe('true');
    btns[0].click();
    flushSync();
    expect(btns[0].getAttribute('aria-pressed')).toBe('false');

    const c2 = demo(h, 'period-comparison');
    expect(c2.querySelector('.cs-mh-delta-up')?.textContent).toContain('4.4%');
    c2.querySelector<HTMLButtonElement>('.cs-mh-trigger')!.dispatchEvent(new Event('pointerenter'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('prior 7-day period');
    expect(c2.querySelectorAll('.cs-paired-row').length).toBe(4);
    expect(c2.querySelector('.center-kpi')?.textContent).toContain('$9.85k');

    const c3 = demo(h, 'fx-cents-live');
    expect(c3.textContent).toContain('1.0842');
    c3.querySelector<HTMLInputElement>('.controls input[type="checkbox"]')!.click();
    flushSync();
    expect(c3.querySelector('.hint-inline')?.textContent).toContain('Window: 5 to 12');
    clickBtn(c3, 'Append settlement');
    expect(c3.querySelector('.hint-inline')?.textContent).toContain('Window: 6 to 13');
    expect(c3.querySelectorAll('.cs-track-row').length).toBe(1);
  },
  'sparklines-sync': (h) => {
    expect(demo(h, 'kpi-sparklines').querySelectorAll('.kpi-tile .cs-sparkline').length).toBe(4);
    const c2 = demo(h, 'row-sparkline-sync');
    expect(c2.querySelector('.overflow-row .cs-sparkline')).not.toBeNull();
    expect(c2.querySelectorAll('.sync-card').length).toBe(3);
  },
  'bar-charts': (h) => {
    const c1 = demo(h, 'column-kpi');
    expect(c1.querySelector('.cs-mh-value')?.textContent).toBe('$11,310');
    c1.querySelector<HTMLButtonElement>('.cs-mh-trigger')!.dispatchEvent(new Event('pointerenter'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('slow page loads');
    expect(c1.querySelectorAll('rect.cs-bar').length).toBe(7);
    expect(c1.querySelectorAll('.cs-grid-h').length).toBeGreaterThan(0);
    expect(c1.querySelectorAll('.cs-grid-d').length).toBe(0);
    expect(c1.querySelectorAll('.cs-grid-v').length).toBe(0);
    clickBtn(c1, 'Dashed');
    expect(c1.querySelectorAll('.cs-grid-h.cs-grid-d').length).toBeGreaterThan(0);
    clickBtn(c1, 'Both');
    expect(c1.querySelectorAll('.cs-grid-v').length).toBeGreaterThan(0);
    clickBtn(c1, 'Off');
    expect(c1.querySelectorAll('.cs-grid-h, .cs-grid-v').length).toBe(0);

    const c2 = demo(h, 'horizontal-stacked');
    expect(c2.querySelectorAll('.cs-bar-row').length).toBe(4);
    const cbs = [...c2.querySelectorAll<HTMLInputElement>('.controls input[type="checkbox"]')];
    cbs[1].click();
    flushSync();
    expect(c2.textContent).toContain('No data for this date range');
  },
  'gauges-status': (h) => {
    const c1 = demo(h, 'arc-gauges');
    expect(c1.querySelectorAll('.gauge-card').length).toBe(3);
    expect(c1.textContent).toContain('2.1s');
    expect(c1.textContent).toContain('p75 2.1s');
    clickBtn(c1, 'Simulate load spike');
    expect(c1.textContent).toContain('3.7s');
    expect(c1.textContent).toContain('p75 3.7s');

    const c2 = demo(h, 'status-ring');
    expect(c2.querySelectorAll('.cs-status-block').length).toBe(30);
    expect(c2.querySelector('.strip-key')?.textContent).toContain('Outage');
    expect(c2.textContent).toContain('99%');
    clickBtn(c2, 'Simulate incident');
    expect(c2.textContent).toContain('93%');
  },
  'distribution-strips': (h) => {
    const c1 = demo(h, 'distribution-pin');
    expect(c1.querySelectorAll('.cs-dist-seg').length).toBe(3);
    expect(c1.textContent).toContain('p75 2.1s');
    const c2 = demo(h, 'dense-table-strips');
    expect(c2.querySelectorAll('.cs-dist-strip').length).toBe(600);
    expect(c2.querySelectorAll('canvas').length).toBe(0);
  },
  'pie-donut-linked': (h) => {
    expect(h.querySelectorAll('.pie-card').length).toBe(2);
    expect(h.querySelectorAll('.cs-donut-legend').length).toBe(0);
    expect(h.querySelectorAll('.cs-donut-row').length).toBe(9);
    expect(h.querySelector('.pie-meta')?.textContent).toContain('2 active slices, 7 zero-value services');
    const slice = h.querySelector('.pie-card .cs-donut-slice[data-index="0"]')!;
    slice.dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 120, bubbles: false }));
    flushSync();
    expect(h.querySelectorAll('.cs-donut-slice[data-index="0"][data-active="true"]').length).toBe(2);
    expect(document.body.querySelectorAll('[role="tooltip"]').length).toBe(1);
    expect(h.querySelector('.pie-meta')?.textContent).toContain('Email');
    h.querySelector<HTMLInputElement>('.controls input[type="checkbox"]')!.click();
    flushSync();
    expect(h.querySelectorAll('.cs-donut-row').length).toBe(2);
  },
  'cohort-retention': (h) => {
    expect(h.querySelector('.cs-cohort-summary')?.textContent).toContain('All cohorts');
    expect(h.querySelectorAll('.cs-cohort-cell').length).toBeGreaterThan(40);
  },
  'vertical-funnel': (h) => {
    const f1 = demo(h, 'standard-funnel');
    const f2 = demo(h, 'steep-log-funnel');
    expect(f1.querySelectorAll('.cs-funnel-bar-v').length).toBe(4);
    expect(f2.querySelector('.cs-funnel')?.getAttribute('data-scaled')).toBe('log');
    clickBtn(f1, 'Horizontal');
    expect(f1.querySelectorAll('.cs-funnel-bar-h').length).toBe(4);
    expect(f1.querySelectorAll('.cs-funnel-row').length).toBe(4);
    expect(f1.querySelector('.cs-funnel-horizontal')).not.toBeNull();
  },
  'flows-lineage': (h) => {
    const c1 = demo(h, 'sankey-flow');
    expect(c1.querySelectorAll('.cs-sankey-node').length).toBe(8);
    expect(c1.querySelectorAll('.cs-sankey-link').length).toBe(11);
    const c2 = demo(h, 'lineage-dag');
    expect(c2.querySelectorAll('.cs-lineage-card').length).toBe(16);
    expect(c2.querySelector('[data-theme="dark"]')).toBeNull();
    expect(c2.querySelectorAll('.controls button').length).toBe(0);
  },
  'trace-geo': (h) => {
    expect(demo(h, 'trace-waterfall').querySelectorAll('.cs-trace-row').length).toBe(8);
    expect(demo(h, 'world-choropleth').querySelectorAll('.cs-map path').length).toBeGreaterThan(100);
  }
};

describe('All 16 consolidated showcase pages end-to-end invariants', () => {
  // Failure mode: adding/renaming a showcase page leaves catalog groups asymmetric or tests uncovered.
  it('organizes 16 showcase pages into 4 symmetric groups with exhaustive CardPreview thumbnails', () => {
    expect(EXAMPLES).toHaveLength(16);
    expect(EXAMPLE_GROUPS).toHaveLength(4);
    expect(EXAMPLE_GROUPS.map((g) => g.items.length)).toEqual([4, 4, 4, 4]);
    expect(Object.keys(patternChecks).sort()).toEqual(EXAMPLES.map((e) => e.slug).sort());
    for (const entry of EXAMPLES) {
      const box = document.createElement('div');
      document.body.appendChild(box);
      const handle = mount(CardPreview, { target: box, props: { slug: entry.slug } });
      flushSync();
      cleanups.push(() => unmount(handle));
      expect(box.querySelector('.pv > *'), `Missing CardPreview for ${entry.slug}`).not.toBeNull();
    }
  });

  // Failure mode: any showcase page renders NaN/Infinity, canvas, dark wrapper, missing nav arrows, or regresses demos.
  it.each(EXAMPLES.map((entry, idx) => [bySlug(entry), entry, idx] as const))(
    '%s renders cleanly in light mode with fixed edge navigation',
    async (_, entry, idx) => {
      const host = await mountPattern(entry.slug);
      const stage = host.querySelector('.stage')!;
      expect(stage).not.toBeNull();
      expect(stage.querySelectorAll('canvas')).toHaveLength(0);
      expect(stage.querySelector('[data-theme="dark"]')).toBeNull();
      expect(stage.innerHTML).not.toMatch(/\bNaN\b|\bInfinity\b/);
      expect(stage.querySelector('.cs-root, svg, table')).not.toBeNull();

      const prevLink = host.querySelector<HTMLAnchorElement>('a.nav-edge.nav-prev');
      const nextLink = host.querySelector<HTMLAnchorElement>('a.nav-edge.nav-next');
      if (idx === 0) expect(prevLink).toBeNull();
      else expect(prevLink?.getAttribute('aria-label')).toBe(`Previous: ${EXAMPLES[idx - 1].title}`);
      if (idx === EXAMPLES.length - 1) expect(nextLink).toBeNull();
      else expect(nextLink?.getAttribute('aria-label')).toBe(`Next: ${EXAMPLES[idx + 1].title}`);

      patternChecks[entry.slug](host);
    }
  );

  // Failure mode: keyboard shortcuts fail to navigate, steal arrows from focused charts, or fire inside inputs.
  it('navigates between examples on arrows, [/], Option+Arrow, or Ctrl+Arrow cleanly', async () => {
    gotoCalls.length = 0;
    const host = await mountPattern('spaghetti-highlight');
    const fire = (t: EventTarget, init: KeyboardEventInit) =>
      t.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
    for (const k of [{ key: 'ArrowRight' }, { key: 'ArrowLeft', altKey: true }, { key: '[' }]) fire(window, k);
    expect(gotoCalls).toEqual(['/examples/zoomable-treemap', '/examples/cohort-pyramid', '/examples/cohort-pyramid']);
    const chartEl = host.querySelector<HTMLElement>('.cs-root')!;
    fire(chartEl, { key: 'ArrowRight' });
    fire(chartEl, { key: 'ArrowRight', ctrlKey: true });
    const input = host.querySelector<HTMLInputElement>('.sp-filter')!;
    fire(input, { key: ']' });
    fire(input, { key: 'ArrowRight', altKey: true });
    expect(gotoCalls).toHaveLength(4);
  });
});
