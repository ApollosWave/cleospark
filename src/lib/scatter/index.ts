import { escapeAttr, escapeHtml } from '../core/escape.js';
import { fmtCoord } from '../core/num.js';
import { computeParetoFrontier, computeScatterLayout } from '../core/pareto.js';
import type {
  ParetoGoal,
  ParetoOptions,
  PlottedScatterPoint,
  ScatterGroupItem,
  ScatterLayout,
  ScatterLayoutOptions,
  ScatterPoint,
  ScatterQuadrant
} from '../core/pareto.js';

export { computeParetoFrontier, computeScatterLayout };
export type {
  ParetoGoal,
  ParetoOptions,
  PlottedScatterPoint,
  ScatterGroupItem,
  ScatterLayout,
  ScatterLayoutOptions,
  ScatterPoint,
  ScatterQuadrant
};

export interface RenderScatterSvgOptions extends ScatterLayoutOptions {
  width?: number;
  height?: number;
  ariaLabel?: string;
}

export function renderScatterSVG(points: ReadonlyArray<ScatterPoint>, opts: RenderScatterSvgOptions = {}): string {
  const w = opts.width ?? 640;
  const h = opts.height ?? 360;
  const pad = { top: 18, right: 20, bottom: 34, left: 48 };
  const pw = Math.max(1, w - pad.left - pad.right);
  const ph = Math.max(1, h - pad.top - pad.bottom);
  const lay = computeScatterLayout(points, opts);
  const px = (pct: number) => fmtCoord(pad.left + (pct / 100) * pw);
  const py = (pct: number) => fmtCoord(pad.top + (pct / 100) * ph);

  let inner = '';
  if (lay.quadrant) {
    const q = lay.quadrant;
    inner +=
      `<rect x="${px(q.left)}" y="${py(q.top)}" width="${fmtCoord((q.width / 100) * pw)}"` +
      ` height="${fmtCoord((q.height / 100) * ph)}" fill="${escapeAttr(q.color)}" fill-opacity="${q.opacity}"/>`;
  }
  const muted = 'var(--cs-text-muted,#64748b)';
  for (const t of lay.yTicks) {
    const ty = py(t.pct);
    inner +=
      `<line x1="${pad.left}" y1="${ty}" x2="${pad.left + pw}" y2="${ty}"` +
      ` stroke="var(--cs-grid,#e2e8f0)" stroke-dasharray="2 3"/>`;
    inner +=
      `<text x="${pad.left - 8}" y="${ty}" text-anchor="end" dominant-baseline="middle"` +
      ` font-size="11" fill="${muted}">${escapeHtml(String(t.value))}</text>`;
  }
  for (const t of lay.xTicks) {
    inner +=
      `<text x="${px(t.pct)}" y="${pad.top + ph + 16}" text-anchor="middle"` +
      ` font-size="11" fill="${muted}">${escapeHtml(String(t.value))}</text>`;
  }
  if (lay.paretoPath) {
    const pts = lay.points
      .filter((p) => p.isPareto)
      .sort((a, b) => a.xPct - b.xPct)
      .map((p) => `${px(p.xPct)},${py(p.yPct)}`)
      .join(' ');
    inner +=
      `<polyline points="${pts}" fill="none" stroke="var(--cs-text,#0f172a)"` +
      ` stroke-width="1.5" stroke-dasharray="2 4" stroke-linecap="round"/>`;
  }
  for (const p of lay.points) {
    inner +=
      `<circle cx="${px(p.xPct)}" cy="${py(p.yPct)}" r="${p.radius}" fill="${escapeAttr(p.color)}"` +
      ` stroke="var(--cs-bg,#ffffff)" stroke-width="1.5"><title>${escapeHtml(p.point.label)}</title></circle>`;
  }
  const lbl = escapeAttr(opts.ariaLabel ?? 'Scatter plot');
  const vb = `0 0 ${w} ${h}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${lbl}">${inner}</svg>`;
}
