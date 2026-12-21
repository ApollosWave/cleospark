import { escapeAttr, escapeHtml } from '../core/escape.js';
import { fmtCoord } from '../core/num.js';
import { computeParetoFrontier, computeScatterLayout, layoutScatterCore } from '../core/pareto.js';
import type {
  ParetoGoal,
  ParetoOptions,
  PlottedScatterPoint,
  PlottedScatterTrajectory,
  ScatterGroupItem,
  ScatterLayout,
  ScatterLayoutOptions,
  ScatterPoint,
  ScatterQuadrant,
  ScatterQuadrantBox,
  ScatterShape,
  ScatterTrajectory,
  ScatterZoneLabelPos
} from '../core/pareto.js';
import { mountScatter, type MountScatterOptions, type ScatterHandle } from './mount.js';

export { computeParetoFrontier, computeScatterLayout, mountScatter };
export type {
  MountScatterOptions,
  ParetoGoal,
  ParetoOptions,
  PlottedScatterPoint,
  PlottedScatterTrajectory,
  ScatterGroupItem,
  ScatterHandle,
  ScatterLayout,
  ScatterLayoutOptions,
  ScatterPoint,
  ScatterQuadrant,
  ScatterQuadrantBox,
  ScatterShape,
  ScatterTrajectory,
  ScatterZoneLabelPos
};

export interface RenderScatterSvgOptions extends ScatterLayoutOptions {
  width?: number;
  height?: number;
  ariaLabel?: string;
}

export function renderScatterSVG(points: ReadonlyArray<ScatterPoint>, opts: RenderScatterSvgOptions = {}): string {
  const w = opts.width ?? 640;
  const h = opts.height ?? 360;
  const L = 48;
  const T = 18;
  const pw = Math.max(1, w - 68);
  const ph = Math.max(1, h - 52);
  const lay = layoutScatterCore(points, opts);
  const sx = (p: number) => L + (p / 100) * pw;
  const sy = (p: number) => T + (p / 100) * ph;
  const bg = 'var(--cs-bg,#ffffff)';
  const muted = 'var(--cs-text-muted,#64748b)';
  const txt = (x: number, y: number, s: string, ex: string) =>
    `<text x="${fmtCoord(x)}" y="${fmtCoord(y)}" ${ex}>${escapeHtml(s)}</text>`;
  const poly = (pts: ReadonlyArray<PlottedScatterPoint>, col: string, sw: number, dash: string) => {
    const da = dash ? ` stroke-dasharray="${dash}"` : '';
    const coords = pts.map((p) => `${fmtCoord(sx(p.xPct))},${fmtCoord(sy(p.yPct))}`).join(' ');
    return (
      `<polyline points="${coords}" fill="none"` +
      ` stroke="${escapeAttr(col)}" stroke-width="${sw}"${da} stroke-linecap="round"/>`
    );
  };

  let out = '';
  for (const q of lay.zones) {
    const qx = sx(q.left);
    const qy = sy(q.top);
    const qw = (q.width / 100) * pw;
    const bdr =
      q.borderStyle === 'none'
        ? ''
        : ` stroke="${escapeAttr(q.borderColor)}" stroke-width="1.2"` +
          (q.borderStyle === 'dashed' ? ' stroke-dasharray="4 3"' : '');
    out +=
      `<rect x="${fmtCoord(qx)}" y="${fmtCoord(qy)}" width="${fmtCoord(qw)}"` +
      ` height="${fmtCoord((q.height / 100) * ph)}" fill="${escapeAttr(q.color)}" fill-opacity="${q.opacity}"${bdr}/>`;
    if (q.label && q.labelPosition !== 'legend') {
      const rt = q.labelPosition === 'inside-top-right';
      const lx = rt ? qx + qw - 6 : qx + (q.labelPosition === 'outside-top' ? 0 : 6);
      const ly = q.labelPosition === 'outside-top' ? qy - (q.subtitle ? 16 : 5) : qy + 13;
      const a = rt ? 'text-anchor="end" ' : '';
      out += txt(lx, ly, q.label, `${a}font-size="10.5" font-weight="600" fill="${escapeAttr(q.borderColor)}"`);
      if (q.subtitle) out += txt(lx, ly + 12, q.subtitle, `${a}font-size="10" fill="${muted}"`);
    }
  }
  for (const t of lay.yTicks) {
    const y = sy(t.pct);
    const fy = fmtCoord(y);
    out +=
      `<line x1="${L}" y1="${fy}" x2="${L + pw}" y2="${fy}"` +
      ' stroke="var(--cs-grid,#e2e8f0)" stroke-dasharray="2 3"/>';
    out += txt(
      L - 8,
      y,
      String(t.value),
      `text-anchor="end" dominant-baseline="middle" font-size="11" fill="${muted}"`
    );
  }
  for (const t of lay.xTicks) {
    out += txt(sx(t.pct), T + ph + 16, String(t.value), `text-anchor="middle" font-size="11" fill="${muted}"`);
  }
  if (lay.paretoPath) {
    out += poly(
      lay.points.filter((p) => p.isPareto).sort((a, b) => a.xPct - b.xPct),
      'var(--cs-text,#0f172a)',
      1.5,
      '2 4'
    );
  }
  for (const tr of lay.trajectories) {
    out += poly(tr.points, tr.color, tr.strokeWidth, tr.dashed ? '6 4' : '');
  }
  for (const p of lay.points) {
    const cx = sx(p.xPct);
    const cy = sy(p.yPct);
    const r = p.radius;
    const fCol = escapeAttr(p.hollow ? bg : p.color);
    const sCol = escapeAttr(p.hollow ? p.color : bg);
    const sty = ` fill="${fCol}" stroke="${sCol}" stroke-width="${p.hollow ? 2 : 1.5}"`;
    const tip = `<title>${escapeHtml(p.point.label)}</title>`;
    if (p.shape === 'diamond') {
      const d = r * 1.35;
      const pts =
        `${fmtCoord(cx)},${fmtCoord(cy - d)} ${fmtCoord(cx + d)},${fmtCoord(cy)} ` +
        `${fmtCoord(cx)},${fmtCoord(cy + d)} ${fmtCoord(cx - d)},${fmtCoord(cy)}`;
      out += `<polygon points="${pts}"${sty}>${tip}</polygon>`;
    } else if (p.shape === 'square') {
      const s = fmtCoord(r * 2);
      out +=
        `<rect x="${fmtCoord(cx - r)}" y="${fmtCoord(cy - r)}" width="${s}"` +
        ` height="${s}" rx="1.2"${sty}>${tip}</rect>`;
    } else {
      out += `<circle cx="${fmtCoord(cx)}" cy="${fmtCoord(cy)}" r="${r}"${sty}>${tip}</circle>`;
    }
  }
  const lbl = escapeAttr(opts.ariaLabel ?? 'Scatter plot');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${lbl}">${out}</svg>`;
}
