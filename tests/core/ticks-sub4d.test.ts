// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

import { formatUtcTick, timeTicks } from '../../src/lib/core/ticks.js';
import { renderToHTML } from '../../src/lib/ssr/index.js';

const HOUR = 3_600_000;
const DAY = 86_400_000;

describe('sub-4-day time tick formatting (no duplicate date labels)', () => {
  // Failure mode: on 1-4 day windows, 6h/12h ticks formatted with month+day only produce
  // repeated labels ("Nov 26", "Nov 26", "Nov 27", "Nov 27") across the X axis.
  it('appends HH:mm for non-midnight ticks on [1d, 4d) spans and keeps midnights compact', () => {
    const t0 = Date.UTC(2026, 10, 26, 0, 0);
    const t1 = Date.UTC(2026, 10, 28, 12, 0);
    const span = t1 - t0; // 2.5 days

    const ticks = [t0, t0 + 12 * HOUR, t0 + 24 * HOUR, t0 + 36 * HOUR, t0 + 48 * HOUR];
    const labels = ticks.map((ms) => formatUtcTick(ms, span, 'en-US', 'UTC'));

    expect(labels).toEqual(['Nov 26', 'Nov 26, 12:00', 'Nov 27', 'Nov 27, 12:00', 'Nov 28']);
    expect(new Set(labels).size).toBe(labels.length);
  });

  // Failure mode: checking UTC midnight instead of local midnight breaks non-UTC and half-hour offset timezones.
  it('checks midnight in the target timeZone (America/New_York and Asia/Kolkata)', () => {
    const span = 2 * DAY;
    // 2026-11-26 05:00 UTC === 2026-11-26 00:00 EST (local midnight in America/New_York)
    const nyMidnight = Date.UTC(2026, 10, 26, 5, 0);
    const nyNoon = Date.UTC(2026, 10, 26, 17, 0);
    expect(formatUtcTick(nyMidnight, span, 'en-US', 'America/New_York')).toBe('Nov 26');
    expect(formatUtcTick(nyNoon, span, 'en-US', 'America/New_York')).toBe('Nov 26, 12:00');

    // 2026-11-25 18:30 UTC === 2026-11-26 00:00 IST (UTC+05:30 local midnight)
    const istMidnight = Date.UTC(2026, 10, 25, 18, 30);
    const istHalfPastSix = Date.UTC(2026, 10, 26, 1, 0); // 06:30 IST
    expect(formatUtcTick(istMidnight, span, 'en-US', 'Asia/Kolkata')).toBe('Nov 26');
    expect(formatUtcTick(istHalfPastSix, span, 'en-US', 'Asia/Kolkata')).toBe('Nov 26, 06:30');
  });

  // Failure mode: boundary drift at exactly 1 day or >= 4 days breaks date-only formatting on week/month charts.
  it('applies day+time starting at exactly 1 day and switches back to date-only at >= 4 days', () => {
    const noon = Date.UTC(2026, 10, 26, 12, 0);
    expect(formatUtcTick(noon, DAY - 1, 'en-US', 'UTC')).toBe('12:00');
    expect(formatUtcTick(noon, DAY, 'en-US', 'UTC')).toBe('Nov 26, 12:00');
    expect(formatUtcTick(noon, 4 * DAY - 1, 'en-US', 'UTC')).toBe('Nov 26, 12:00');
    expect(formatUtcTick(noon, 4 * DAY, 'en-US', 'UTC')).toBe('Nov 26');
  });

  // Failure mode: SSR HTML output on a 2.5-day hourly series still emits duplicate X tick strings.
  it('renders distinct X tick labels in renderToHTML for a 2.5-day hourly time series', () => {
    const start = Date.UTC(2026, 10, 26, 0, 0);
    const xs = Array.from({ length: 61 }, (_, i) => new Date(start + i * HOUR));
    const ys = xs.map((_, i) => 20 + (i % 12) * 3);
    const ticks = timeTicks(+xs[0], +xs[xs.length - 1], 6, 640, 'UTC');
    expect(ticks.length).toBeGreaterThanOrEqual(4);

    const wrap = document.createElement('div');
    wrap.innerHTML = renderToHTML({
      kind: 'line',
      data: { x: xs, series: [{ id: 'rps', y: ys }] },
      xAxis: { tickCount: 6 }
    });
    const rendered = [...wrap.querySelectorAll('.cs-tick-x')].map((el) => el.textContent ?? '');
    expect(rendered.length).toBeGreaterThanOrEqual(4);
    expect(new Set(rendered).size).toBe(rendered.length);
    expect(rendered.some((l) => /\d{2}:\d{2}/.test(l))).toBe(true);
  });
});
