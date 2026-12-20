// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount } from 'svelte';
import type { Component, Snippet } from 'svelte';
import { createServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import DonutChart, {
  type DonutCenterContext,
  type DonutItem,
  type DonutSliceContext
} from '../../src/lib/svelte/charts/DonutChart.svelte';
import FunnelChart, { type FunnelStage, type FunnelStageContext } from '../../src/lib/svelte/charts/FunnelChart.svelte';
import PieChart from '../../src/lib/svelte/charts/PieChart.svelte';

const nineWithSevenZeros: DonutItem[] = Array.from({ length: 9 }, (_, i) => ({
  id: `s${i}`,
  label: `Service ${String.fromCharCode(65 + i)}`,
  value: i === 1 ? 75 : i === 4 ? 25 : 0
}));

const funnelStages: FunnelStage[] = [
  { id: 'sessions', label: 'Sessions', value: 1000, delta: 14 },
  { id: 'cart', label: 'Added to cart', value: 400, delta: -10 },
  { id: 'checkout', label: 'Reached checkout', value: 200, delta: 5 },
  { id: 'completed', label: 'Completed', value: 80, delta: 0 }
];

const hosts: HTMLElement[] = [];
let origTemplateInnerHtml: PropertyDescriptor | undefined;

// Work around happy-dom 17.x stripping bare <tr>/<td> when parsing <template>.innerHTML.
beforeAll(() => {
  origTemplateInnerHtml = Object.getOwnPropertyDescriptor(HTMLTemplateElement.prototype, 'innerHTML');
  if (!origTemplateInnerHtml?.set) return;
  const origSet = origTemplateInnerHtml.set;
  Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', {
    configurable: true,
    get: origTemplateInnerHtml.get,
    set(value: string) {
      if (typeof value === 'string' && value.trimStart().startsWith('<tr')) {
        const wrapper = document.createElement('table');
        wrapper.innerHTML = `<tbody>${value}</tbody>`;
        this.content.replaceChildren(...wrapper.querySelector('tbody')!.childNodes);
        return;
      }
      origSet.call(this, value);
    }
  });
});

afterAll(() => {
  if (origTemplateInnerHtml) {
    Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', origTemplateInnerHtml);
  }
});

function makeHost(): HTMLElement {
  const host = document.createElement('div');
  document.body.appendChild(host);
  hosts.push(host);
  return host;
}

function renderInto<P extends object, B extends keyof P & string = never>(
  Comp: Component<P, object, B>,
  props: NoInfer<P>
): { host: HTMLElement; destroy: () => void } {
  const host = makeHost();
  const handle = mount(Comp as unknown as Component<Record<string, unknown>>, {
    target: host,
    props: props as Record<string, unknown>
  });
  flushSync();
  return { host, destroy: () => unmount(handle) };
}

function fire(el: Element, type: string): void {
  el.dispatchEvent(new Event(type, { bubbles: false }));
  flushSync();
}

const attrs = (root: ParentNode, sel: string, attr: string) =>
  [...root.querySelectorAll(sel)].map((el) => el.getAttribute(attr));

function expectPortaledFocusTip(host: HTMLElement, selector: string, destroy: () => void): void {
  host.querySelector<HTMLElement>('.cs-root')!.style.setProperty('--cs-tooltip-bg', '#111827');
  fire(host.querySelector(selector)!, 'focus');
  const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
  expect([tip?.parentElement, host.querySelector('[role="tooltip"]')]).toEqual([document.body, null]);
  for (const v of [tip?.style.left, tip?.style.top]) expect(v).toMatch(/^\d+(?:\.\d+)?px$/);
  expect(tip?.style.getPropertyValue('--cs-tooltip-bg')).toBe('#111827');
  destroy();
  expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
}

async function withSsrServer(
  fn: (render: (modPath: string, props: Record<string, unknown>) => Promise<string>) => Promise<void>
): Promise<void> {
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  try {
    const svelteServer = await server.ssrLoadModule('svelte/server');
    await fn(async (modPath, props) => {
      const mod = await server.ssrLoadModule(modPath);
      return svelteServer.render(mod.default, { props }).body as string;
    });
  } finally {
    await server.close();
  }
}

afterEach(() => {
  while (hosts.length > 0) {
    hosts.pop()?.remove();
  }
});

describe('DonutChart and PieChart', () => {
  // Failure mode: zero-value items emit stray SVG stroke paths or disappear from breakdown table by default.
  it('emits exactly 2 SVG slice paths for 9 items with 7 zeros and toggles hideZeroRows', () => {
    const full = renderInto(DonutChart, { data: nineWithSevenZeros, showTable: true });
    expect(full.host.querySelectorAll('svg path')).toHaveLength(2);
    expect(full.host.querySelectorAll('.cs-donut-slice')).toHaveLength(2);
    expect(attrs(full.host, '.cs-donut-slice', 'stroke-width')).toEqual(['2', '2']);
    expect(full.host.querySelectorAll('.cs-donut-row')).toHaveLength(9);
    expect(full.host.querySelectorAll('.cs-donut-legend-item')).toHaveLength(9);
    expect(attrs(full.host, '.cs-donut-slice', 'data-index')).toEqual(['1', '4']);
    full.destroy();

    const hidden = renderInto(DonutChart, { data: nineWithSevenZeros, showTable: true, hideZeroRows: true });
    expect(hidden.host.querySelectorAll('svg path')).toHaveLength(2);
    expect(hidden.host.querySelectorAll('.cs-donut-row')).toHaveLength(2);
    expect(hidden.host.querySelectorAll('.cs-donut-legend-item')).toHaveLength(2);
    expect(attrs(hidden.host, '.cs-donut-row', 'data-index')).toEqual(['1', '4']);
    hidden.destroy();
  });

  // Failure mode: single 100% slice collapses its SVG arc command or omits the inner donut cutout.
  it('renders a valid two-arc ring for a single 100% slice and zero paths for all-zero data', () => {
    const single = renderInto(DonutChart, { data: [{ label: 'Only', value: 100 }], size: 200 });
    const paths = single.host.querySelectorAll('svg path');
    expect(paths).toHaveLength(1);
    expect(paths[0].getAttribute('stroke-width')).toBe('0');
    const d = paths[0].getAttribute('d') ?? '';
    expect([d.match(/M /g)?.length, d.match(/A /g)?.length]).toEqual([2, 4]);
    expect(d).not.toContain('NaN');
    single.destroy();

    const zero = renderInto(DonutChart, {
      data: [
        { label: 'A', value: 0 },
        { label: 'B', value: 0 }
      ],
      showTable: true
    });
    expect(zero.host.querySelectorAll('svg path')).toHaveLength(0);
    expect(zero.host.querySelector('.cs-donut-track')).not.toBeNull();
    expect(zero.host.querySelectorAll('.cs-donut-row')).toHaveLength(2);
    zero.destroy();
  });

  // Failure mode: PieChart leaks an inner hole arc instead of forcing innerRadius={0}.
  it('renders solid pie geometry without an inner hole arc in PieChart', () => {
    const multi = renderInto(PieChart, { data: nineWithSevenZeros, showTable: true, hideZeroRows: true });
    const paths = [...multi.host.querySelectorAll('svg path')];
    expect(paths).toHaveLength(2);
    for (const path of paths) {
      const d = path.getAttribute('d') ?? '';
      expect(d.match(/A /g)).toHaveLength(1);
      expect(d.match(/M /g)).toHaveLength(1);
      expect(d).toContain(' L ');
    }
    expect(multi.host.querySelectorAll('.cs-donut-row')).toHaveLength(2);
    multi.destroy();

    const single = renderInto(PieChart, { data: [{ label: 'All', value: 42 }] });
    const singleD = single.host.querySelector('svg path')?.getAttribute('d') ?? '';
    expect(singleD.match(/M /g)).toHaveLength(1);
    expect(singleD.match(/A /g)).toHaveLength(2);
    single.destroy();
  });

  // Failure mode: hovering/focusing a table row, legend button, or slice drifts out of sync across views.
  it('cross-highlights slice, legend, and table row bidirectionally on hover and focus', () => {
    const { host, destroy } = renderInto(DonutChart, { data: nineWithSevenZeros, showTable: true, hideZeroRows: true });
    const row4 = host.querySelector('.cs-donut-row[data-index="4"]')!;
    fire(row4, 'pointerenter');
    expect(host.querySelector('.cs-donut-slice[data-index="4"]')?.getAttribute('data-active')).toBe('true');
    expect(host.querySelector('.cs-donut-legend-item[data-index="4"]')?.getAttribute('data-active')).toBe('true');
    expect(host.querySelector('.cs-donut-row[data-index="4"]')?.getAttribute('data-active')).toBe('true');
    expect(host.querySelector('.cs-donut-slice[data-index="1"]')?.classList.contains('is-dimmed')).toBe(true);
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Service E');
    expect(host.querySelector('[role="tooltip"]')).toBeNull();

    fire(row4, 'pointerleave');
    expect(host.querySelectorAll('[data-active="true"]')).toHaveLength(0);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    const slice1 = host.querySelector('.cs-donut-slice[data-index="1"]')!;
    fire(slice1, 'focus');
    expect(host.querySelector('.cs-donut-row[data-index="1"]')?.getAttribute('data-active')).toBe('true');
    expect(host.querySelector('.cs-donut-legend-item[data-index="1"]')?.getAttribute('data-active')).toBe('true');
    fire(slice1, 'blur');
    expect(host.querySelectorAll('[data-active="true"]')).toHaveLength(0);

    fire(host.querySelector('.cs-donut-legend-item[data-index="4"]')!, 'pointerenter');
    expect(host.querySelector('.cs-donut-slice[data-index="4"]')?.classList.contains('is-active')).toBe(true);
    expect(host.querySelector('.cs-donut-row[data-index="4"]')?.classList.contains('is-active')).toBe(true);
    destroy();
  });

  // Failure mode: hovering a zero-value row pops a bogus tooltip or fails to dim positive slices.
  it('dims positive slices without opening a tooltip when hovering a zero-value row', () => {
    const { host, destroy } = renderInto(DonutChart, { data: nineWithSevenZeros, showTable: true });
    const zeroRow = host.querySelector('.cs-donut-row[data-index="0"]')!;
    fire(zeroRow, 'pointerenter');
    expect(zeroRow.getAttribute('data-active')).toBe('true');
    expect(host.querySelectorAll('.cs-donut-slice.is-dimmed')).toHaveLength(2);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    destroy();
  });

  // Failure mode: keyboard focus leaves tooltip unpositioned, unportaled, missing theme vars, or leaked on unmount.
  it('portals focused slice tooltip to document.body with numeric px coordinates, theme vars, and cleanup', () => {
    const { host, destroy } = renderInto(DonutChart, { data: nineWithSevenZeros, showTable: true });
    expectPortaledFocusTip(host, '.cs-donut-slice[data-index="1"]', destroy);
  });

  // Failure mode: DonutChart loading leaks SVG or SSR fails to escape malicious labels/colors or render snippets.
  it('handles loading state, snippets, and XSS escaping in SSR', async () => {
    const loading = renderInto(DonutChart, { data: nineWithSevenZeros, loading: true });
    expect(loading.host.querySelector('svg')).toBeNull();
    expect(loading.host.querySelector('.cs-root')?.getAttribute('aria-busy')).toBe('true');
    loading.destroy();

    await withSsrServer(async (render) => {
      const evil: DonutItem[] = [
        { label: '<script>alert(1)</script>', value: 50, color: 'red;background:url(javascript:1)' },
        { label: '<img onerror=1>', value: 50, color: 'expression(alert(1))' }
      ];
      const body = await render('/src/lib/svelte/charts/DonutChart.svelte', { data: evil, showTable: true });
      expect(body).not.toContain('<script>');
      expect(body).not.toContain('<img');
      expect(body).not.toContain('url(');
      expect(body).not.toContain('expression(');
      expect(body).toContain('&lt;script>alert(1)&lt;/script>');

      const center = ((renderer: { push: (chunk: string) => void }, ctx: DonutCenterContext) => {
        renderer.push(`<span class="kpi-center">${ctx.total}</span>`);
      }) as unknown as Snippet<[DonutCenterContext]>;
      const tooltip = ((renderer: { push: (chunk: string) => void }, ctx: DonutSliceContext) => {
        renderer.push(`<span>${ctx.value}</span>`);
      }) as unknown as Snippet<[DonutSliceContext]>;
      const empty = ((renderer: { push: (chunk: string) => void }) => {
        renderer.push('<div class="custom-empty">None</div>');
      }) as unknown as Snippet;

      const withCenter = await render('/src/lib/svelte/charts/DonutChart.svelte', {
        data: [{ label: 'Rev', value: 985 }],
        center,
        tooltip
      });
      expect(withCenter).toContain('class="kpi-center">985</span>');

      const withEmpty = await render('/src/lib/svelte/charts/DonutChart.svelte', { data: [], empty });
      expect(withEmpty).toContain('custom-empty');
      expect(withEmpty).not.toContain('<svg');
    });
  });
});

describe('FunnelChart', () => {
  // Failure mode: vertical funnel drops sloped connectors, stage pct/count headers, or delta labels.
  it('renders vertical stepped columns with sloped cubic connectors, headers, and delta', () => {
    const { host, destroy } = renderInto(FunnelChart, { data: funnelStages });
    expect(host.querySelectorAll('.cs-funnel-stage')).toHaveLength(4);
    const connectors = [...host.querySelectorAll('.cs-funnel-connector path')];
    expect(connectors).toHaveLength(3);
    for (const path of connectors) {
      const d = path.getAttribute('d') ?? '';
      expect(d).toMatch(/^M 0 [\d.]+ C 50 [\d.]+ 50 [\d.]+ 100 [\d.]+ L 100 100 L 0 100 Z$/);
      expect(d).not.toContain('NaN');
    }
    expect(host.textContent).toContain('100.0%');
    expect(host.textContent).toContain('1,000');
    expect(host.textContent).toContain('↗ 14%');
    expect(host.textContent).toContain('↘ 10%');
    expect(host.textContent).toContain('↘ 60.0%');
    const deltaClasses = [...host.querySelectorAll('.cs-funnel-delta')].map((el) =>
      el.classList.contains('cs-delta-up') ? 'up' : el.classList.contains('cs-delta-down') ? 'down' : 'flat'
    );
    expect(deltaClasses).toEqual(['up', 'down', 'up', 'flat']);
    destroy();
  });

  // Failure mode: horizontal orientation breaks bar layout or omits drop-off percentages.
  it('renders horizontal progress bars with drop-off percentages', () => {
    const { host, destroy } = renderInto(FunnelChart, { data: funnelStages, orientation: 'horizontal' });
    expect(host.querySelectorAll('.cs-funnel-row')).toHaveLength(4);
    expect(host.querySelectorAll('.cs-funnel-connector')).toHaveLength(0);
    const bars = [...host.querySelectorAll('.cs-funnel-bar-h')];
    expect(bars).toHaveLength(4);
    expect(bars[0].getAttribute('style')).toContain('width: 100.00%');
    expect(bars[1].getAttribute('style')).toContain('width: 40.00%');
    expect(host.textContent).toContain('↘ 60.0%');
    expect(host.textContent).toContain('↘ 50.0%');
    destroy();
  });

  // Failure mode: zero starting count or zero previous stage divides by zero and renders NaN% or Infinity%.
  it('displays em-dash placeholder instead of NaN% or Infinity% on zero-start and zero-prev stages', () => {
    const zeroStart: FunnelStage[] = [
      { label: 'Sessions', value: 0 },
      { label: 'Cart', value: 50 },
      { label: 'Checkout', value: 25 }
    ];
    for (const orientation of ['vertical', 'horizontal'] as const) {
      const sel = orientation === 'vertical' ? '.cs-funnel-pct' : '.cs-funnel-row-pct';
      const view = renderInto(FunnelChart, { data: zeroStart, orientation });
      expect([...view.host.querySelectorAll(sel)].map((el) => el.textContent?.trim())).toEqual(['—', '—', '—']);
      expect(view.host.textContent).not.toContain('NaN');
      expect(view.host.textContent).not.toContain('Infinity');
      view.destroy();
    }

    let seenCtx: FunnelStageContext | null = null;
    const tipView = renderInto(FunnelChart, {
      data: zeroStart,
      tooltip: ((_anchor: unknown, ctx: () => FunnelStageContext) => {
        seenCtx = ctx();
      }) as unknown as Snippet<[FunnelStageContext]>
    });
    fire(tipView.host.querySelector('.cs-funnel-stage[data-index="0"]')!, 'pointerenter');
    expect((seenCtx as FunnelStageContext | null)?.pctOfStart).toBeNull();
    tipView.destroy();

    const zeroPrev = renderInto(FunnelChart, {
      data: [
        { label: 'Sessions', value: 100 },
        { label: 'Cart', value: 0 },
        { label: 'Checkout', value: 20 }
      ],
      orientation: 'horizontal'
    });
    expect(zeroPrev.host.textContent).not.toContain('NaN');
    expect(zeroPrev.host.textContent).not.toContain('Infinity');
    expect([...zeroPrev.host.querySelectorAll('.cs-funnel-row-drop')].map((el) => el.textContent?.trim())).toEqual([
      '',
      '↘ 100.0%',
      '—'
    ]);
    zeroPrev.destroy();
  });

  // Failure mode: FunnelChart hover ignores activeIndex/tooltip or loading state leaks bars/SVG.
  it('highlights active stage with tooltip on hover, supports loading/empty, and escapes SSR', async () => {
    const view = renderInto(FunnelChart, { data: funnelStages });
    const stage1 = view.host.querySelector('.cs-funnel-stage[data-index="1"]')!;
    fire(stage1, 'pointerenter');
    expect(stage1.getAttribute('data-active')).toBe('true');
    expect(view.host.querySelectorAll('.cs-funnel-stage.is-dimmed')).toHaveLength(3);
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Drop-off 60.0%');
    expect(view.host.querySelector('[role="tooltip"]')).toBeNull();
    view.destroy();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    const loading = renderInto(FunnelChart, { data: funnelStages, loading: true });
    expect(loading.host.querySelector('.cs-funnel-grid')).toBeNull();
    expect(loading.host.querySelector('.cs-root')?.getAttribute('aria-busy')).toBe('true');
    loading.destroy();

    await withSsrServer(async (render) => {
      const evil: FunnelStage[] = [
        { label: '<script>x</script>', value: 100, color: 'url(javascript:1)' },
        { label: 'Next', value: 40 }
      ];
      const body = await render('/src/lib/svelte/charts/FunnelChart.svelte', { data: evil });
      expect(body).not.toContain('<script>');
      expect(body).not.toContain('url(');
      expect(body).toContain('&lt;script>x&lt;/script>');

      const empty = ((renderer: { push: (chunk: string) => void }) => {
        renderer.push('<div class="funnel-empty">Empty</div>');
      }) as unknown as Snippet;
      const tooltip = ((renderer: { push: (chunk: string) => void }, ctx: FunnelStageContext) => {
        renderer.push(`<span>${ctx.value}</span>`);
      }) as unknown as Snippet<[FunnelStageContext]>;
      const withEmpty = await render('/src/lib/svelte/charts/FunnelChart.svelte', { data: [], empty, tooltip });
      expect(withEmpty).toContain('funnel-empty');
    });
  });

  // Failure mode: keyboard focus on funnel stage leaves tooltip unpositioned, unportaled, or leaked on unmount.
  it('portals focused stage tooltip to document.body with numeric px coordinates, theme vars, and cleanup', () => {
    const { host, destroy } = renderInto(FunnelChart, { data: funnelStages });
    expectPortaledFocusTip(host, '.cs-funnel-stage[data-index="1"]', destroy);
  });
});
