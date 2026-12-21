import { escapeHtml, safeColor } from '../core/escape.js';
import { clamp, fmtCoord, isFin } from '../core/num.js';
import { STATUS_COLORS } from '../core/palette.js';
import { buildAreaPath, buildDivergingAreaPaths, buildLinePath, buildScatterPath } from '../core/path.js';
import type { PathOpts } from '../core/path.js';
import { DEFAULT_EMPTY_TEXT, buildPlotLayout } from '../core/plot-model.js';
import type { PlotLayout } from '../core/plot-model.js';
import { classifyThreshold, thresholdGradientStops } from '../core/thresholds.js';
import type { StaticChartSpec } from '../core/types.js';

const DASH = ' stroke-dasharray="4 3"';
const CAP = ' stroke-linecap="round"';
const fAttr = (fill: string, op = 1): string =>
  `fill="${escapeHtml(fill)}"${op < 1 ? ` fill-opacity="${fmtCoord(op)}"` : ''}`;
const stAttr = (c: string, w: number, ex = ''): string =>
  `fill="none" stroke="${escapeHtml(c)}" stroke-width="${fmtCoord(w)}"${ex} vector-effect="non-scaling-stroke"`;
const pFill = (d: string, fill: string, op: number): string => (d ? `<path d="${d}" ${fAttr(fill, op)}/>` : '');
const pLine = (d: string, c: string, w: number, ex = ''): string => (d ? `<path d="${d}" ${stAttr(c, w, ex)}/>` : '');
const sLine = (x1: number, y1: number, x2: number, y2: number, c: string, st?: 'dashed' | 'solid'): string =>
  isFin(x1 + y1 + x2 + y2)
    ? `<line x1="${fmtCoord(x1)}" y1="${fmtCoord(y1)}" x2="${fmtCoord(x2)}" y2="${fmtCoord(y2)}" ` +
      `${stAttr(c, 1, st !== 'solid' ? DASH : '')}/>`
    : '';
const axLine = (v: number, vert: boolean, c: string, st?: 'dashed' | 'solid'): string =>
  v >= 0 && v <= 100 ? sLine(vert ? v : 0, vert ? 0 : v, vert ? v : 100, vert ? 100 : v, c, st) : '';
const sRect = (x: number, y: number, w: number, h: number, fill: string, op = 1): string => {
  if (!isFin(x + y + w + h) || x + w < 0 || x > 100 || y + h < 0 || y > 100) return '';
  const x0 = clamp(x, 0, 100);
  const y0 = clamp(y, 0, 100);
  return (
    `<rect x="${fmtCoord(x0)}" y="${fmtCoord(y0)}" width="${fmtCoord(clamp(x + w, 0, 100) - x0)}"` +
    ` height="${fmtCoord(clamp(y + h, 0, 100) - y0)}" ${fAttr(fill, op)}/>`
  );
};

export function renderSvgInner(spec: StaticChartSpec, m: PlotLayout): string {
  if (m.empty) return `<title>${escapeHtml(spec.emptyText ?? DEFAULT_EMPTY_TEXT)}</title>`;
  let defs = '';
  let bg = '';
  let data = '';
  let fg = '';
  const { xSc, xOf, yAt, xc } = m;

  for (const [x, y, w, h, c, o] of m.zs) bg += sRect(x, y, w, h, c, o);
  const allTh = spec.thresholds ?? [];
  for (const th of allTh) {
    if (th.style === 'none') continue;
    const isX = th.axis === 'x';
    const sc = isX ? xSc : yAt(th.yAxisId);
    if (sc) fg += axLine(sc(th.value), isX, safeColor(th.color, STATUS_COLORS.warn), th.style);
  }
  for (const a of spec.annotations ?? []) {
    const c = safeColor(a.color, STATUS_COLORS.unknown);
    if (a.kind === 'vertical') {
      fg += axLine(xOf(a.x), true, c, a.style);
    } else {
      const sc = yAt(a.yAxisId);
      if (a.kind === 'band') {
        const yA = sc(a.from);
        const yB = sc(a.to);
        bg += sRect(0, Math.min(yA, yB), 100, Math.abs(yB - yA), c, a.opacity ?? 0.12);
      } else {
        fg +=
          a.kind === 'horizontal'
            ? axLine(sc(a.value), false, c, a.style)
            : sLine(xOf(a.x1), sc(a.y1), xOf(a.x2), sc(a.y2), c, a.style);
      }
    }
  }

  const xt = allTh.filter((t) => t.axis === 'x');
  let prefix = '';

  m.sd.forEach((sd, i) => {
    const s = sd.s;
    const o: PathOpts = { curve: s.curve, connectNulls: s.connectNulls ?? spec.connectNulls };
    const yt = allTh.filter((t) => t.axis !== 'x' && (!t.yAxisId || t.yAxisId === s.yAxisId));
    let st = sd.c;
    if (sd.eff !== 'bar' && s.colorMode === 'threshold' && yt.length) {
      if (!prefix) {
        if (spec.id) {
          prefix = spec.id.replace(/[^\w-]/g, '-');
        } else {
          const key = JSON.stringify([
            spec.kind,
            spec.title,
            spec.data.x[0],
            m.vis.map((v) => [v.id, v.color, v.y[0]]),
            allTh
          ]);
          let h = 2166136261;
          for (let k = 0; k < key.length; k++) h = Math.imul(h ^ key.charCodeAt(k), 16777619);
          prefix = `cs-${(h >>> 0).toString(36)}`;
        }
      }
      const gid = `${prefix}-tg-${i}`;
      const stops = thresholdGradientStops(yt, yAt(s.yAxisId), sd.c)
        .map((p) => `<stop offset="${fmtCoord(p.offset)}%" stop-color="${escapeHtml(safeColor(p.color, sd.c))}"/>`)
        .join('');
      defs +=
        `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">` +
        `${stops}</linearGradient>`;
      st = `url(#${gid})`;
    }
    if (sd.cy) data += pLine(buildLinePath(xc, sd.cy, o), sd.c, 1.5, `${DASH} stroke-opacity="0.55"`);
    const op = s.fillOpacity ?? 0.22;
    const sw = s.strokeWidth ?? 2;
    const dot = (ys: Array<number | null>, w: number) => pLine(buildScatterPath(xc, ys), st, w, CAP);
    const drawLn = (ys: Array<number | null>) => {
      const d = buildLinePath(xc, ys, o);
      const ln = /[LC]/.test(d) ? pLine(d, st, sw, s.dashed ? DASH : '') : '';
      const pm = s.showPoints ?? spec.showPoints;
      return ln + (!ln || pm === 'always' || (pm === 'auto' && xc.length <= 40) ? dot(ys, sw + 3.5) : '');
    };
    const eff = sd.eff;
    if (eff === 'bar') {
      const slot = m.bi.indexOf(i);
      const gw = m.bw * m.bi.length;
      const thr = s.colorMode === 'threshold';
      let pY: number | null = null;
      let pX: number | null = null;
      xc.forEach((x, j) => {
        const y = sd.ys[j];
        const yv = s.y[m.xi[j]];
        if (y === null || !isFin(yv)) return;
        let fill = sd.c;
        if (thr) {
          if (yt.length) fill = safeColor(classifyThreshold(yv, pY, yt, fill, s), fill);
          if (xt.length && isFin(m.xn[j])) {
            fill = safeColor(classifyThreshold(m.xn[j], pX, xt, fill, s, 'x'), fill);
            pX = m.xn[j];
          }
        }
        data += sRect(x - gw / 2 + slot * m.bw, Math.min(y, sd.z), m.bw, Math.abs(sd.z - y), fill);
        pY = yv;
      });
    } else if (eff === 'scatter') {
      data += dot(sd.ys, s.strokeWidth ?? 6);
    } else if (eff === 'diverging-area') {
      const div = buildDivergingAreaPaths(xc, sd.ys, sd.z, o);
      data +=
        pFill(div.positive, safeColor(s.color, STATUS_COLORS.good), op) +
        pFill(div.negative, STATUS_COLORS.poor, op) +
        drawLn(sd.ys);
    } else {
      const sk = eff === 'stacked-area';
      const ys = sk ? (sd.y1 ?? sd.ys) : sd.ys;
      if (eff !== 'line') data += pFill(buildAreaPath(xc, ys, sk ? (sd.y0 ?? sd.z) : sd.z, o), sd.c, op);
      data += drawLn(ys);
    }
  });

  return `${defs ? `<defs>${defs}</defs>` : ''}${bg}${data}${fg}`;
}

export function renderToSVG(spec: StaticChartSpec): string {
  const m = buildPlotLayout(spec);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"' +
    ` class="cs-svg" role="img" aria-label="${escapeHtml(spec.ariaLabel ?? spec.title ?? 'Chart')}">` +
    `${renderSvgInner(spec, m)}</svg>`
  );
}
