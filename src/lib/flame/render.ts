import { escapeAttr, escapeHtml } from '../core/escape.js';
import { formatSI } from '../core/format.js';
import { fmtCoord, isFin } from '../core/num.js';
import {
  layoutFlame,
  type FlameDirection,
  type FlameLayout,
  type FlameLayoutOptions,
  type FlameNode
} from '../core/presets/flame.js';
import { FLAME_BASE_CSS } from './styles.js';

export interface FlameRenderOptions extends FlameLayoutOptions {
  direction?: FlameDirection;
  rowHeight?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  ariaLabel?: string;
  emptyText?: string;
  className?: string;
  theme?: 'light' | 'dark';
  labelMinWidthPct?: number;
  showReadout?: boolean;
  inlineStyles?: boolean;
}

export const safeRowHeight = (h?: number): number => (isFin(h) ? Math.max(16, h) : 22);

export function formatFlameValue(value: number, unit = 'samples', fmt?: (v: number) => string): string {
  if (fmt) return fmt(value);
  const num = Math.abs(value) >= 1e3 ? formatSI(value, 1) : fmtCoord(value, 1);
  return unit ? `${num} ${unit}` : num;
}

export function frameLocation(node: Pick<FlameNode, 'file' | 'line' | 'module'>): string {
  return node.file ? (node.line ? `${node.file}:${node.line}` : node.file) : (node.module ?? '');
}

export const fmtValPct = (v: number, pct: number, u: string, f?: (n: number) => string): string =>
  `${formatFlameValue(v, u, f)} (${pct.toFixed(1)}%)`;

export function renderFlameStage(
  layout: FlameLayout,
  o: {
    direction: FlameDirection;
    rowHeight: number;
    labelMinWidthPct: number;
    unit: string;
    formatValue?: (v: number) => string;
    stageRole?: 'callers' | 'callees';
    nativeTitle?: boolean;
  }
): string {
  const { direction, rowHeight: rh, labelMinWidthPct: minLbl, unit, formatValue, stageRole, nativeTitle = true } = o;
  const rows = stageRole ? layout.frames.filter((f) => f.depth > 0) : layout.frames;
  if (!rows.length) return '';
  const minD = stageRole ? 1 : 0;
  const depths = Math.max(1, layout.maxDepth - minD + 1);
  const stageAttr = stageRole ? ` data-stage="${stageRole}"` : '';

  const bars = rows
    .map((f) => {
      const lv = f.depth - minD;
      const top = (direction === 'flame' ? depths - 1 - lv : lv) * rh;
      const cls =
        'cs-fl-frame' +
        (f.isRoot ? ' is-root' : '') +
        (f.isAncestor ? ' is-anc' : '') +
        (layout.hasQuery ? (f.isMatched ? ' is-match' : ' is-dim') : '');
      const loc = frameLocation(f.node);
      const tStr = escapeAttr(
        `${f.node.name}${loc ? ` [${loc}]` : ''} | Total: ${fmtValPct(f.value, f.totalPct, unit, formatValue)}, ` +
          `Self: ${fmtValPct(f.selfValue, f.selfPct, unit, formatValue)}`
      );
      const titleAttr = nativeTitle ? ` title="${tStr}"` : '';
      const sty =
        `left:${fmtCoord(f.xPct, 3)}%;width:${fmtCoord(f.widthPct, 3)}%;` +
        `top:${top}px;height:${rh}px;line-height:${rh}px;background:${f.color}`;
      const lbl = f.widthPct >= minLbl ? escapeHtml(f.node.name) : '';
      return (
        `<button type="button" class="${cls}" data-frame-id="${escapeAttr(f.id)}" data-depth="${f.depth}" ` +
        `data-name="${escapeAttr(f.node.name)}"${stageAttr}${titleAttr} aria-label="${tStr}" ` +
        `style="${sty}">${lbl}</button>`
      );
    })
    .join('');

  return `<div class="cs-fl-stage" style="height:${depths * rh}px">${bars}</div>`;
}

export function wrapFlameShell(
  body: string,
  total: number,
  opts: FlameRenderOptions,
  css: string,
  extraReadout = ''
): string {
  const { ariaLabel = 'Flame graph', className, theme, showReadout = false } = opts;
  const cls = className ? `cs-root cs-flame ${escapeAttr(className)}` : 'cs-root cs-flame';
  const tAttr = theme === 'light' || theme === 'dark' ? ` data-theme="${theme}"` : '';
  const styleTag = css ? `<style>${css}</style>` : '';
  const readout =
    showReadout && total > 0
      ? '<div class="cs-fl-readout"><span class="cs-fl-readout-main">' +
        `Total: ${escapeHtml(formatFlameValue(total, opts.unit ?? 'samples', opts.formatValue))}` +
        `${extraReadout}</span></div>`
      : '';
  return (
    `${styleTag}<div class="${cls}"${tAttr} role="region" aria-label="${escapeAttr(ariaLabel)}">` +
    `${readout}${body}</div>`
  );
}

export function renderFlameGraph(root: FlameNode, opts: FlameRenderOptions = {}): string {
  const layout = layoutFlame(root, opts);
  const stageOpts = {
    direction: opts.direction ?? 'icicle',
    rowHeight: safeRowHeight(opts.rowHeight),
    labelMinWidthPct: opts.labelMinWidthPct ?? 4.5,
    unit: opts.unit ?? 'samples',
    formatValue: opts.formatValue
  };
  const body = layout.frames.length
    ? renderFlameStage(layout, stageOpts)
    : `<div class="cs-fl-empty">${escapeHtml(opts.emptyText ?? 'No profiling samples')}</div>`;
  return wrapFlameShell(
    body,
    layout.totalValue,
    opts,
    opts.inlineStyles === false ? '' : FLAME_BASE_CSS,
    layout.hasQuery ? ` · Matched: ${layout.matchedPct.toFixed(1)}%` : ''
  );
}
