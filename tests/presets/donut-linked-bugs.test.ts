// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { flushSync, mount, unmount } from 'svelte';
import { compile } from 'svelte/compiler';
import { SvelteMap } from 'svelte/reactivity';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import DonutChart, { type DonutItem } from '../../src/lib/svelte/charts/DonutChart.svelte';
import PieChart from '../../src/lib/svelte/charts/PieChart.svelte';

const items: DonutItem[] = [
  { id: 'email', label: 'Email', value: 6400, color: '#13acf0' },
  { id: 'search', label: 'Search', value: 3450, color: '#10b981' },
  { id: 'social', label: 'Social', value: 0, color: '#0d9488' }
];

const cleanups: Array<() => void> = [];
let origTemplateInnerHtml: PropertyDescriptor | undefined;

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

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

describe('DonutChart and PieChart linked-hover, alignment, and pointer tracking regressions', () => {
  // Failure mode: .cs-donut-table td (0,1,1) overrides .cs-donut-num (0,1,0) and .is-active uses invisible --cs-surface.
  it('emits higher-specificity right-align rules for numeric cells and visible selection highlight', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../../src/lib/svelte/charts/DonutChart.svelte'), 'utf8');
    const css = compile(src, { filename: 'DonutChart.svelte', css: 'external' }).css?.code ?? '';
    expect(css).toMatch(/\.cs-donut-table[^\n{]*th\.cs-donut-num[\s\S]*?text-align:\s*right/);
    expect(css).toMatch(/\.cs-donut-table[^\n{]*td\.cs-donut-num[\s\S]*?text-align:\s*right/);
    expect(css).toMatch(/\.cs-donut-row[^\n{]*\.is-active[\s\S]*?--cs-selection/);
    expect(css).not.toMatch(/\.cs-donut-row[^\n{]*\.is-active\s*\{[^}]*--cs-surface[,)]/);
  });

  // Failure mode: sharing activeIndex across DonutChart + PieChart opens duplicate ghost tooltips simultaneously.
  it('cross-highlights linked DonutChart and PieChart while opening only one tooltip on the hovered chart', () => {
    const store = new SvelteMap<string, number | null>([['idx', null]]);
    const hostA = document.createElement('div');
    const hostB = document.createElement('div');
    document.body.append(hostA, hostB);

    const makeProps = (showTable = false) => ({
      data: items,
      showLegend: false,
      showTable,
      get activeIndex() {
        return store.get('idx') ?? null;
      },
      set activeIndex(v: number | null) {
        store.set('idx', v);
      }
    });

    const donut = mount(DonutChart, { target: hostA, props: makeProps(true) });
    const pie = mount(PieChart, { target: hostB, props: makeProps(false) });
    cleanups.push(
      () => unmount(donut),
      () => unmount(pie)
    );
    flushSync();

    const donutSlice = hostA.querySelector('.cs-donut-slice[data-index="0"]')!;
    donutSlice.dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 140, bubbles: false }));
    flushSync();

    expect(hostA.querySelector('.cs-donut-slice[data-index="0"]')?.getAttribute('data-active')).toBe('true');
    expect(hostB.querySelector('.cs-donut-slice[data-index="0"]')?.getAttribute('data-active')).toBe('true');
    expect(document.body.querySelectorAll('[role="tooltip"]')).toHaveLength(1);

    donutSlice.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
    flushSync();
    expect(document.body.querySelectorAll('[role="tooltip"]')).toHaveLength(0);

    const pieSlice = hostB.querySelector('.cs-donut-slice[data-index="1"]')!;
    pieSlice.dispatchEvent(new PointerEvent('pointerenter', { clientX: 460, clientY: 150, bubbles: false }));
    flushSync();

    expect(hostA.querySelector('.cs-donut-row[data-index="1"]')?.getAttribute('data-active')).toBe('true');
    expect(document.body.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Search');
  });

  // Failure mode: hovering a breakdown table row lacks pointermove tracking and freezes the tooltip in place.
  it('updates tooltip coordinates as the pointer moves across a breakdown table row', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(DonutChart, { target: host, props: { data: items, showTable: true, showLegend: false } });
    cleanups.push(() => unmount(handle));
    flushSync();

    const row = host.querySelector('.cs-donut-row[data-index="0"]')!;
    row.dispatchEvent(new PointerEvent('pointerenter', { clientX: 80, clientY: 90, bubbles: false }));
    flushSync();
    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]')!;
    const left1 = parseFloat(tip.style.left);
    const top1 = parseFloat(tip.style.top);

    row.dispatchEvent(new PointerEvent('pointermove', { clientX: 260, clientY: 185, bubbles: true }));
    flushSync();
    const left2 = parseFloat(tip.style.left);
    const top2 = parseFloat(tip.style.top);

    expect(left2).toBeGreaterThan(left1 + 100);
    expect(top2).toBeGreaterThan(top1 + 50);
  });
});
