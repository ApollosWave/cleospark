import { escapeHtml, safeColor } from '../core/escape.js';
import { fmtCoord, isFin } from '../core/num.js';
import { STATUS_COLORS } from '../core/palette.js';
import { buildAreaPath, buildDivergingAreaPaths, buildLinePath, buildScatterPath } from '../core/path.js';
import type { PathOpts } from '../core/path.js';
import { DEFAULT_EMPTY_TEXT, buildPlotLayout } from '../core/plot-model.js';
import type { PlotLayout, RenderKind, RenderedSeriesData } from '../core/plot-model.js';
import { classifyThreshold, thresholdGradientStops } from '../core/thresholds.js';
import type { StaticChartSpec, ThresholdSpec } from '../core/types.js';

interface DrawCtx {
  m: PlotLayout;
  sd: RenderedSeriesData;
  i: number;
  st: string;
  o: PathOpts;
  yt: ReadonlyArray<ThresholdSpec>;
  xt: ReadonlyArray<ThresholdSpec>;
}

const DASH = ' stroke-dasharray="4 3"';
const fAttr = (fill: string, op = 1): string =>
  `fill="${escapeHtml(fill)}"${op < 1 ? ` fill-opacity="${fmtCoord(op)}"` : ''}`;
const stAttr = (c: string, w: number, ex = ''): string =>
  `fill="none" stroke="${escapeHtml(c)}" stroke-width="${fmtCoord(w)}"${ex} vector-effect="non-scaling-stroke"`;
const pFill = (d: string, fill: string, op: number): string => (d ? `<path d="${d}" ${fAttr(fill, op)}/>` : '');
const pLine = (d: string, c: string, w: number, ex = ''): string => (d ? `<path d="${d}" ${stAttr(c, w, ex)}/>` : '');
const sLine = (x1: number, y1: number, x2: number, y2: number, c: string, st?: 'dashed' | 'solid'): string =>
  Number.isFinite(x1 + y1 + x2 + y2)
    ? `<line x1="${fmtCoord(x1)}" y1="${fmtCoord(y1)}" x2="${fmtCoord(x2)}" y2="${fmtCoord(y2)}" ` +
      `${stAttr(c, 1, st !== 'solid' ? DASH : '')}/>`
    : '';
const vLine = (x: number, c: string, st?: 'dashed' | 'solid'): string =>
  x >= 0 && x <= 100 ? sLine(x, 0, x, 100, c, st) : '';
const hLine = (y: number, c: string, st?: 'dashed' | 'solid'): string => sLine(0, y, 100, y, c, st);
const sRect = (x: number, y: number, w: number, h: number, fill: string, op = 1): string =>
  Number.isFinite(x + y + w + h)
    ? `<rect x="${fmtCoord(x)}" y="${fmtCoord(y)}" width="${fmtCoord(w)}" height="${fmtCoord(h)}" ${fAttr(fill, op)}/>`
    : '';

const drawLine = (c: DrawCtx, ys: Array<number | null> = c.sd.ys): string =>
  pLine(buildLinePath(c.m.xc, ys, c.o), c.st, c.sd.s.strokeWidth ?? 2, c.sd.s.dashed ? DASH : '');

const fillAndLine = (c: DrawCtx, ys: Array<number | null>, base: number | number[]): string =>
  pFill(buildAreaPath(c.m.xc, ys, base, c.o), c.sd.c, c.sd.s.fillOpacity ?? 0.22) + drawLine(c, ys);

const SERIES_RENDERERS: Record<RenderKind, (c: DrawCtx) => string> = {
  bar({ m, sd, i, yt, xt }) {
    const slot = m.bi.indexOf(i);
    const gw = m.bw * m.bi.length;
    const thr = sd.s.colorMode === 'threshold';
    let pY: number | null = null;
    let pX: number | null = null;
    let out = '';
    m.xc.forEach((x, j) => {
      const y = sd.ys[j];
      const yv = sd.s.y[m.xi[j]];
      if (y === null || !isFin(yv)) return;
      let fill = sd.c;
      if (thr) {
        if (yt.length) fill = safeColor(classifyThreshold(yv, pY, yt, fill, sd.s), fill);
        if (xt.length && Number.isFinite(m.xn[j])) {
          fill = safeColor(classifyThreshold(m.xn[j], pX, xt, fill, sd.s), fill);
          pX = m.xn[j];
        }
      }
      out += sRect(x - gw / 2 + slot * m.bw, Math.min(y, sd.z), m.bw, Math.abs(sd.z - y), fill);
      pY = yv;
    });
    return out;
  },
  scatter: (c) => pLine(buildScatterPath(c.m.xc, c.sd.ys), c.st, c.sd.s.strokeWidth ?? 6, ' stroke-linecap="round"'),
  line: (c) => drawLine(c),
  area: (c) => fillAndLine(c, c.sd.ys, c.sd.z),
  'stacked-area': (c) => fillAndLine(c, c.sd.y1 ?? c.sd.ys, c.sd.y0 ?? c.sd.z),
  'diverging-area'(c) {
    const div = buildDivergingAreaPaths(c.m.xc, c.sd.ys, c.sd.z, c.o);
    const op = c.sd.s.fillOpacity ?? 0.22;
    return (
      pFill(div.positive, safeColor(c.sd.s.color, STATUS_COLORS.good), op) +
      pFill(div.negative, STATUS_COLORS.poor, op) +
      drawLine(c)
    );
  }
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
    const c = safeColor(th.color, STATUS_COLORS.warn);
    fg +=
      th.axis === 'x' ? (xSc ? vLine(xSc(th.value), c, th.style) : '') : hLine(yAt(th.yAxisId)(th.value), c, th.style);
  }
  for (const a of spec.annotations ?? []) {
    const c = safeColor(a.color, STATUS_COLORS.unknown);
    if (a.kind === 'vertical') {
      fg += vLine(xOf(a.x), c, a.style);
    } else {
      const sc = yAt(a.yAxisId);
      if (a.kind === 'band') {
        const yA = sc(a.from);
        const yB = sc(a.to);
        bg += sRect(0, Math.min(yA, yB), 100, Math.abs(yB - yA), c, a.opacity ?? 0.12);
      } else {
        fg +=
          a.kind === 'horizontal'
            ? hLine(sc(a.value), c, a.style)
            : sLine(xOf(a.x1), sc(a.y1), xOf(a.x2), sc(a.y2), c, a.style);
      }
    }
  }

  const xt = allTh.filter((t) => t.axis === 'x').map((t) => ({ ...t, axis: 'y' as const }));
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
      const gid = escapeHtml(`${prefix}-tg-${i}`);
      const stops = thresholdGradientStops(yt, yAt(s.yAxisId), sd.c)
        .map((p) => `<stop offset="${fmtCoord(p.offset)}%" stop-color="${escapeHtml(safeColor(p.color, sd.c))}"/>`)
        .join('');
      defs +=
        `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">` +
        `${stops}</linearGradient>`;
      st = `url(#${gid})`;
    }
    if (sd.cy) data += pLine(buildLinePath(xc, sd.cy, o), sd.c, 1.5, `${DASH} stroke-opacity="0.55"`);
    data += SERIES_RENDERERS[sd.eff]({ m, sd, i, st, o, yt, xt });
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
