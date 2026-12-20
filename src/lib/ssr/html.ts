import { escapeHtml } from '../core/escape.js';
import { formatSI } from '../core/format.js';
import { fmtCoord } from '../core/num.js';
import { DEFAULT_EMPTY_TEXT, buildPlotLayout, formatX } from '../core/plot-model.js';
import type { PlotLayout, PlotLayoutSpec } from '../core/plot-model.js';
import { formatUtcTick } from '../core/ticks.js';
import { renderSvgInner } from './svg.js';

const ABS = 'position:absolute;';
const PE = 'pointer-events:none';
const MUTED = 'var(--cs-text-muted)';
const lbl = (cls: string, pos: string, text: string, c = MUTED, sz = 11): string =>
  `<span class="${cls}" style="${ABS}${pos};font-size:${sz}px;color:${c};white-space:nowrap;${PE}">` +
  `${escapeHtml(text)}</span>`;
const gridLine = (cls: string, pos: string, edge: string): string =>
  `<div class="${cls}" style="${ABS}${pos};border-${edge}:1px solid var(--cs-grid,#e2e8f0);${PE}"></div>`;

export function renderPlotHtml(spec: PlotLayoutSpec, m: PlotLayout): string {
  const isSpark = spec.kind === 'sparkline';
  const h = spec.height ?? (isSpark ? 40 : 240);
  const title =
    spec.title && !isSpark
      ? `<div class="cs-title" style="font-size:13px;font-weight:600;margin-bottom:6px">${escapeHtml(spec.title)}</div>`
      : '';
  const head =
    `<div class="cs-root"${spec.theme === 'dark' ? ' data-theme="dark"' : ''} role="img"` +
    ` aria-label="${escapeHtml(spec.ariaLabel ?? spec.title ?? 'Chart')}"` +
    ` style="height:${fmtCoord(h)}px;display:flex;flex-direction:column">${title}`;

  if (m.empty) {
    return (
      `${head}<div class="cs-empty" style="flex:1;display:flex;align-items:center;justify-content:center;` +
      `color:${MUTED};font-size:13px">${escapeHtml(spec.emptyText ?? DEFAULT_EMPTY_TEXT)}</div></div>`
    );
  }

  const { yAxes, yAxis, xAxis } = spec;
  let nfLoc: string | undefined;
  let nf: Intl.NumberFormat;
  const scalar = (v: number, loc?: string): string => {
    if (loc) {
      if (loc !== nfLoc) {
        nfLoc = loc;
        nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
      }
      return nf.format(v);
    }
    return Math.abs(v) >= 1e3 ? formatSI(v) : fmtCoord(v);
  };

  let grid = '';
  let ov = '';
  let hasRight = false;

  const pushY = (id: string, cls: string, side: string, dx: number, emitGrid: boolean): boolean => {
    const ticks = m.yt.get(id);
    if (!ticks) return false;
    const sc = m.yAt(id);
    const cfg = (yAxes && yAxes[id]) || yAxis;
    const fmt = cfg?.format ?? spec.formatY;
    const loc = cfg?.locale ?? spec.locale;
    for (const v of ticks) {
      const yPct = fmtCoord(sc(v));
      if (emitGrid) grid += gridLine('cs-grid-h', `left:0;right:0;top:${yPct}%`, 'top');
      ov += lbl(cls, `${side}:100%;top:${yPct}%;transform:translate(${dx}px,-50%)`, fmt ? fmt(v) : scalar(v, loc));
    }
    return true;
  };

  if (!isSpark) {
    const rightId = yAxes && Object.keys(yAxes).find((id) => id !== m.dy && yAxes[id].position === 'right');
    const defCfg = (yAxes && yAxes[m.dy]) || yAxis;
    const defRight = !rightId && defCfg?.position === 'right';
    hasRight = Boolean(rightId && pushY(rightId, 'cs-tick-y-right', 'left', 6, false)) || defRight;
    pushY(
      m.dy,
      defRight ? 'cs-tick-y-right' : 'cs-tick-y',
      defRight ? 'left' : 'right',
      defRight ? 6 : -6,
      (defCfg?.grid ?? yAxis?.grid) !== false
    );
    const tz = xAxis?.timeZone ?? spec.timeZone;
    const xLoc = xAxis?.locale ?? spec.locale;
    const span = m.xSc ? Math.abs(m.xSc.domain[1] - m.xSc.domain[0]) : 0;
    const gv = xAxis?.grid === true;
    const ang = xAxis?.tickAngle ?? 0;
    const xTf =
      ang < 0
        ? `transform-origin:100% 0;transform:translate(-100%,6px) rotate(${fmtCoord(ang)}deg)`
        : ang > 0
          ? `transform-origin:0 0;transform:translate(0,6px) rotate(${fmtCoord(ang)}deg)`
          : 'transform:translate(-50%,6px)';
    for (let ti = 0; ti < m.xt.length; ti++) {
      const [pos, val] = m.xt[ti];
      const xPct = fmtCoord(pos);
      if (gv) grid += gridLine('cs-grid-v', `top:0;bottom:0;left:${xPct}%`, 'left');
      const fb =
        val instanceof Date
          ? formatUtcTick(+val, span, xLoc, tz)
          : typeof val === 'number'
            ? scalar(val, xLoc)
            : String(val);
      const pref = xAxis?.tickPrefix ? xAxis.tickPrefix(val, ti) : '';
      const txt = pref ? `${pref} ${formatX(spec, val, fb)}` : formatX(spec, val, fb);
      ov += lbl('cs-tick-x', `left:${xPct}%;top:100%;${xTf}`, txt);
    }
    for (const [x, y, , , c, , l] of m.zs) {
      if (l) ov += lbl('cs-zone-label', `left:${fmtCoord(x + 1)}%;top:${fmtCoord(y + 1)}%`, l, escapeHtml(c), 10);
    }
    for (const v of m.vl) {
      if (v.label) {
        ov += lbl(
          'cs-annotation-label',
          `left:${fmtCoord(v.xPct)}%;top:${v.lane * 15}px;transform:translateX(3px)`,
          v.label,
          escapeHtml(v.color!),
          10
        );
      }
    }
    if (yAxis?.label) ov += lbl('cs-axis-label-y', 'left:0;top:-12px', yAxis.label, MUTED, 10);
    if (xAxis?.label)
      ov += lbl('cs-axis-label-x', 'right:0;top:100%;transform:translateY(6px)', xAxis.label, MUTED, 10);
  }

  const p = spec.padding;
  const d = isSpark ? 2 : 0;
  const leftOnlyRight = !yAxes && yAxis?.position === 'right';
  const pad = [
    p?.top ?? (d || 14),
    p?.right ?? (d || (hasRight ? 48 : 12)),
    p?.bottom ?? (d || 24),
    p?.left ?? (d || (leftOnlyRight ? 12 : 48))
  ]
    .map((n) => `${fmtCoord(n)}px`)
    .join(' ');

  const svg =
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="cs-svg"' +
    ' style="width:100%;height:100%;display:block;overflow:visible" aria-hidden="true">' +
    `${renderSvgInner(spec, m)}</svg>`;
  return (
    `${head}<div class="cs-frame" style="flex:1;position:relative;padding:${pad};box-sizing:border-box">` +
    `<div class="cs-plot" style="position:relative;width:100%;height:100%">${grid}${svg}${ov}</div></div></div>`
  );
}

export function renderToHTML(spec: PlotLayoutSpec): string {
  return renderPlotHtml(spec, buildPlotLayout(spec));
}
