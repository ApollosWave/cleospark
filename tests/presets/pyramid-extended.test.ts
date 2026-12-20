// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildPyramidModel, computeVisibleCohorts, type PopulationRecord } from '../../src/lib/core/presets/pyramid.js';
import CohortPyramid from '../../src/lib/svelte/charts/CohortPyramid.svelte';
import EditorialSection from '../../src/routes/examples/sections/EditorialSection.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function stubReducedMotion(reduce: boolean): void {
  const noop = () => {};
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q: string) =>
      ({
        matches: reduce && q.includes('prefers-reduced-motion'),
        media: q,
        onchange: null,
        addListener: noop,
        removeListener: noop,
        addEventListener: noop,
        removeEventListener: noop,
        dispatchEvent: () => false
      }) as MediaQueryList
  );
}

function mountComp<P extends object>(Comp: unknown, props: P): { host: HTMLDivElement; destroy: () => void } {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(Comp as never, { target: host, props: props as never });
  flushSync();
  let active = true;
  const destroy = () => {
    if (!active) return;
    active = false;
    unmount(handle);
  };
  cleanups.push(destroy);
  return { host, destroy };
}

const saasSample: PopulationRecord[] = [
  { year: 2024, age: 0, groupA: 140_000, groupB: 80_000 },
  { year: 2024, age: 1, groupA: 120_000, groupB: 110_000 },
  { year: 2024, age: 2, groupA: 95_000, groupB: 135_000 },
  { year: 2025, age: 0, groupA: 160_000, groupB: 90_000 },
  { year: 2025, age: 1, groupA: 120_000, groupB: 140_000 },
  { year: 2025, age: 2, groupA: 100_000, groupB: 180_000 },
  { year: 2026, age: 0, groupA: 180_000, groupB: 120_000 },
  { year: 2026, age: 1, groupA: 140_000, groupB: 160_000 },
  { year: 2026, age: 2, groupA: 105_000, groupB: 195_000 }
];

describe('CohortPyramid domain formatters & stacked mode', () => {
  // Failure mode: hardcoded '0 yrs old', 'Born', or SI labels leak when domain formatters are provided.
  it('renders custom step, cohort, age, Y, and tooltip formatters without hardcoded labels', () => {
    stubReducedMotion(true);
    const { host } = mountComp(CohortPyramid, {
      records: saasSample,
      ageStep: 1,
      initialYear: 2025,
      groupALabel: 'Self-Serve',
      groupBLabel: 'Enterprise',
      formatStep: (y: number) => `FY${y}`,
      formatCohort: (b: number) => `V${String(b).slice(2)}`,
      formatAge: (a: number, z: boolean) => (z ? 'New' : `Yr ${a}`),
      formatY: (v: number) => `$${(v / 1000).toFixed(0)}k`,
      formatTooltipValue: (v: number) => `$${v.toLocaleString('en-US')}`
    });

    const stepEl = host.querySelector<HTMLElement>('[data-year]')!;
    expect([stepEl.getAttribute('data-year'), stepEl.textContent?.trim()]).toEqual(['2025', 'FY2025']);

    const xLabels = [...host.querySelectorAll('.cs-pyr-xtick')].map((el) => el.textContent?.trim());
    expect(xLabels).toEqual(['Yr 2', 'Yr 1', 'New']);
    expect(host.textContent).not.toContain('0 yrs old');

    const cohorts = [...host.querySelectorAll('.cs-pyr-byear')].map((el) => el.textContent?.trim());
    expect(cohorts).toEqual(expect.arrayContaining(['V23', 'V24', 'V25']));

    const yLabels = [...host.querySelectorAll('.cs-pyr-ytick')].map((el) => el.textContent?.trim() ?? '');
    expect(yLabels.length).toBeGreaterThan(0);
    expect(yLabels.every((l) => /^\$\d+k$/.test(l))).toBe(true);

    const col = host.querySelector<HTMLElement>('[data-birth-year="2025"]')!;
    col.dispatchEvent(new PointerEvent('pointerenter', { clientX: 140, clientY: 90, bubbles: false }));
    flushSync();
    const tipText = document.body.querySelector<HTMLElement>('[role="tooltip"]')?.textContent ?? '';
    for (const token of ['$160,000', '$90,000', 'New', 'V25']) expect(tipText).toContain(token);
    expect(tipText).not.toContain('Born 2025');
  });

  // Failure mode: stacked mode reuses overlay yMax (clipping A+B) or places both bars at bottom: 0%.
  it('scales Y domain to combined A + B in stacked mode and stacks bar B atop bar A without overlap', () => {
    const overlayModel = buildPyramidModel(saasSample, 1, 'overlay');
    const stackedModel = buildPyramidModel(saasSample, 1, 'stacked');
    expect(overlayModel.yMax).toBeLessThan(300_000);
    expect(stackedModel.yMax).toBeGreaterThanOrEqual(300_000);

    const dom = { x0: 2023.5, x1: 2026.5 };
    const heights = stackedModel.birthYears.flatMap((b) => {
      const pair = stackedModel.byYearBirth[2026]?.[b];
      return [pair?.a ?? 0, pair?.b ?? 0];
    });
    const active = computeVisibleCohorts(stackedModel, 2026, dom, dom, heights).filter((c) => c.inActiveYear);
    expect(active).toHaveLength(3);
    for (const c of active) {
      expect(c.bottomBPct).toBeCloseTo(c.hAPct, 4);
      expect(c.bottomBPct + c.hBPct).toBeLessThanOrEqual(100.001);
    }

    stubReducedMotion(true);
    const { host } = mountComp(CohortPyramid, {
      records: saasSample,
      ageStep: 1,
      initialYear: 2026,
      mode: 'stacked'
    });
    expect(host.querySelector('.cs-pyr-stage')?.getAttribute('data-mode')).toBe('stacked');
    const col = host.querySelector<HTMLElement>('[data-birth-year="2026"]')!;
    const hA = Number.parseFloat(col.querySelector<HTMLElement>('.cs-pyr-bar-a')!.style.height);
    const bB = Number.parseFloat(col.querySelector<HTMLElement>('.cs-pyr-bar-b')!.style.bottom);
    const hB = Number.parseFloat(col.querySelector<HTMLElement>('.cs-pyr-bar-b')!.style.height);
    expect(hA).toBeGreaterThan(0);
    expect(hB).toBeGreaterThan(0);
    expect(bB).toBeCloseTo(hA, 2);
    expect(hA + hB).toBeLessThanOrEqual(100.01);
  });
});

describe('CohortPyramid pinning, playback, slider & keyboard shortcuts', () => {
  // Failure mode: pinning loses state across year steps, fails to dim siblings, or clear/Escape fails to reset.
  it('pins clicked cohort across steps, dims siblings, and clears via pill button or Escape', () => {
    stubReducedMotion(true);
    const { host } = mountComp(CohortPyramid, { records: saasSample, ageStep: 1, initialYear: 2025 });

    const col2024 = host.querySelector<HTMLElement>('[data-birth-year="2024"]')!;
    col2024.click();
    flushSync();
    expect([col2024.getAttribute('data-pinned'), col2024.getAttribute('aria-pressed')]).toEqual(['true', 'true']);
    expect(col2024.classList.contains('is-dimmed')).toBe(false);

    const col2025 = host.querySelector<HTMLElement>('[data-birth-year="2025"]')!;
    expect([col2025.classList.contains('is-dimmed'), col2025.getAttribute('data-dimmed')]).toEqual([true, 'true']);

    const clearBtn = host.querySelector<HTMLButtonElement>('[data-action="clear-pin"]')!;
    expect(clearBtn.textContent).toContain('Tracking 2024');

    host.querySelector<HTMLButtonElement>('[data-action="next-year"]')!.click();
    flushSync();
    const moved = host.querySelector<HTMLElement>('[data-birth-year="2024"]')!;
    expect([moved.getAttribute('data-pinned'), moved.getAttribute('data-age')]).toEqual(['true', '2']);

    clearBtn.click();
    flushSync();
    expect(host.querySelector('[data-pinned="true"]')).toBeNull();
    expect(host.querySelectorAll('.cs-pyr-col.is-dimmed')).toHaveLength(0);

    const col2026 = host.querySelector<HTMLElement>('[data-birth-year="2026"]')!;
    col2026.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    expect(col2026.getAttribute('data-pinned')).toBe('true');

    host
      .querySelector<HTMLElement>('.cs-pyr')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(host.querySelector('[data-pinned="true"]')).toBeNull();
  });

  // Failure mode: play interval leaks on pause/unmount, fails to loop, or ignores Space/Arrow shortcuts.
  it('advances and loops years during playback and stops on pause, manual step, and unmount', () => {
    vi.useFakeTimers();
    stubReducedMotion(true);
    const changes: number[] = [];
    const { host, destroy } = mountComp(CohortPyramid, {
      records: saasSample,
      ageStep: 1,
      initialYear: 2025,
      playIntervalMs: 500,
      onYearChange: (y: number) => changes.push(y)
    });

    const playBtn = host.querySelector<HTMLButtonElement>('[data-action="toggle-play"]')!;
    const yearVal = () => host.querySelector<HTMLElement>('[data-year]')?.getAttribute('data-year');
    expect(playBtn.getAttribute('aria-pressed')).toBe('false');

    playBtn.click();
    flushSync();
    expect(playBtn.getAttribute('aria-pressed')).toBe('true');

    vi.advanceTimersByTime(500);
    flushSync();
    expect(yearVal()).toBe('2026');

    vi.advanceTimersByTime(500);
    flushSync();
    expect(yearVal()).toBe('2024');

    playBtn.click();
    flushSync();
    vi.advanceTimersByTime(1500);
    flushSync();
    expect([playBtn.getAttribute('aria-pressed'), yearVal()]).toEqual(['false', '2024']);

    const root = host.querySelector<HTMLElement>('.cs-pyr')!;
    root.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    flushSync();
    expect(playBtn.getAttribute('aria-pressed')).toBe('true');

    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    flushSync();
    expect([yearVal(), playBtn.getAttribute('aria-pressed')]).toEqual(['2025', 'false']);

    playBtn.click();
    flushSync();
    const countBeforeUnmount = changes.length;
    destroy();
    vi.advanceTimersByTime(2000);
    expect(changes.length).toBe(countBeforeUnmount);
  });

  // Failure mode: range slider fails to jump directly to target year, skips onYearChange, or leaves playback running.
  it('jumps directly to any year via range slider, fires onYearChange, and pauses playback', () => {
    vi.useFakeTimers();
    stubReducedMotion(true);
    const changes: number[] = [];
    const { host } = mountComp(CohortPyramid, {
      records: saasSample,
      ageStep: 1,
      initialYear: 2024,
      onYearChange: (y: number) => changes.push(y)
    });

    const playBtn = host.querySelector<HTMLButtonElement>('[data-action="toggle-play"]')!;
    playBtn.click();
    flushSync();
    const slider = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect([slider.min, slider.max, slider.value]).toEqual(['0', '2', '0']);
    expect(slider.getAttribute('aria-label')).toBeTruthy();

    slider.value = '2';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(host.querySelector<HTMLElement>('[data-year]')?.getAttribute('data-year')).toBe('2026');
    expect(changes).toEqual([2026]);
    expect(playBtn.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Showcase 02 (cohort-pyramid) 3-demo page', () => {
  // Failure mode: Showcase 02 drops any of the 3 cohort demos or breaks mode toggle.
  it('renders Demographics toggle, SaaS Vintages, and pre-pinned E-Commerce demos', () => {
    stubReducedMotion(true);
    const { host } = mountComp(EditorialSection, { slug: 'cohort-pyramid' as const });

    expect(host.querySelectorAll('.cs-pyr')).toHaveLength(3);
    const d1 = host.querySelector<HTMLElement>('[data-demo="demographics-pyramid"]')!;
    const d2 = host.querySelector<HTMLElement>('[data-demo="saas-vintages"]')!;
    const d3 = host.querySelector<HTMLElement>('[data-demo="ecommerce-buyers"]')!;

    expect(d1.querySelector('[data-year]')?.getAttribute('data-year')).toBe('2030');
    expect(d1.querySelector('.cs-pyr-stage')?.getAttribute('data-mode')).toBe('overlay');
    const stackedBtn = [...d1.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Stacked')
    )!;
    stackedBtn.click();
    flushSync();
    expect(d1.querySelector('.cs-pyr-stage')?.getAttribute('data-mode')).toBe('stacked');

    for (const token of ['Self-Serve', 'Enterprise', 'New', '1 yr']) expect(d2.textContent).toContain(token);
    expect(d2.textContent).toMatch(/\$\d+k/);

    for (const token of ['Mobile', 'Desktop', 'Yr 1']) expect(d3.textContent).toContain(token);
    expect(d3.querySelector('[data-birth-year="2021"]')?.getAttribute('data-pinned')).toBe('true');
  });
});
