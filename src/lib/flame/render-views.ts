import { escapeAttr, escapeHtml } from '../core/escape.js';
import {
  layoutFlame,
  type FlameLayout,
  type FlameNode,
  type FlameTableSort,
  type FlameView
} from '../core/presets/flame.js';
import { aggregateFlameTable, buildSandwich, type FlameSandwich } from '../core/presets/flame-views.js';
import {
  fmtValPct,
  frameLocation,
  renderFlameStage,
  safeRowHeight,
  wrapFlameShell,
  type FlameRenderOptions
} from './render.js';
import { FLAME_BASE_CSS, FLAME_UI_CSS } from './styles.js';

export interface FlameViewRenderOptions extends FlameRenderOptions {
  view?: FlameView;
  tableSort?: FlameTableSort;
  sandwichTarget?: string | null;
  /** @internal Suppress native `title` attribute when interactive tooltip is active. */
  nativeTitle?: boolean;
}

export interface FlameBodyResult {
  html: string;
  layout: FlameLayout | null;
  sandwich: FlameSandwich | null;
  view: FlameView;
  total: number;
  hasQ: boolean;
  mPct: number;
  mVal: number;
}

const emptyDiv = (msg: string) => `<div class="cs-fl-empty">${msg}</div>`;

export function renderFlameTable(
  root: FlameNode,
  o: {
    sortBy?: FlameTableSort;
    query?: string;
    unit?: string;
    emptyText?: string;
    formatValue?: (v: number) => string;
  } = {}
): string {
  const sortBy = o.sortBy ?? 'self';
  const unit = o.unit ?? 'samples';
  const rows = aggregateFlameTable(root, { sortBy, query: o.query });
  if (!rows.length) {
    return emptyDiv(escapeHtml(o.query?.trim() ? 'No matching frames' : (o.emptyText ?? 'No profiling samples')));
  }
  const thSort = (col: FlameTableSort, lbl: string) =>
    `<th scope="col" class="cs-fl-num"><button type="button" class="cs-fl-sort" data-sort="${col}">` +
    `${lbl}${sortBy === col ? ' ↓' : ''}</button></th>`;
  const body = rows
    .slice(0, 200)
    .map((r) => {
      const loc = frameLocation(r);
      return (
        `<tr tabindex="0" data-table-fn="${escapeAttr(r.name)}">` +
        `<td class="cs-fl-fn" title="${escapeAttr(r.name)}">${escapeHtml(r.name)}` +
        `${loc ? `<span class="cs-fl-sub">${escapeHtml(loc)}</span>` : ''}</td>` +
        `<td class="cs-fl-num">${escapeHtml(fmtValPct(r.selfValue, r.selfPct, unit, o.formatValue))}</td>` +
        `<td class="cs-fl-num">${escapeHtml(fmtValPct(r.totalValue, r.totalPct, unit, o.formatValue))}</td>` +
        `<td class="cs-fl-num">${r.calls}</td></tr>`
      );
    })
    .join('');
  const note =
    rows.length > 200 ? `<div class="cs-fl-sub" style="padding:4px 8px">Top 200 of ${rows.length}</div>` : '';
  return (
    '<div class="cs-fl-twrap"><table class="cs-fl-table"><thead><tr><th scope="col">Function</th>' +
    `${thSort('self', 'Self')}${thSort('total', 'Total')}<th scope="col" class="cs-fl-num">Calls</th>` +
    `</tr></thead><tbody>${body}</tbody></table>${note}</div>`
  );
}

export function renderFlameSandwich(
  root: FlameNode,
  opts: FlameViewRenderOptions = {}
): { html: string; sandwich: FlameSandwich | null } {
  const sw = buildSandwich(root, opts.sandwichTarget, opts);
  if (!sw) return { html: emptyDiv(escapeHtml(opts.emptyText ?? 'No profiling samples')), sandwich: null };
  const shared = {
    rowHeight: safeRowHeight(opts.rowHeight),
    labelMinWidthPct: opts.labelMinWidthPct ?? 4.5,
    unit: opts.unit ?? 'samples',
    formatValue: opts.formatValue,
    nativeTitle: opts.nativeTitle
  };
  const up = renderFlameStage(sw.callers, { ...shared, direction: 'flame', stageRole: 'callers' });
  const dn = renderFlameStage(sw.callees, { ...shared, direction: 'icicle', stageRole: 'callees' });
  const mid =
    `<div class="cs-fl-sw-mid"><span>${escapeHtml(sw.targetName)}</span>` +
    `<span>Total ${sw.targetPct.toFixed(1)}% · Self ${sw.selfPct.toFixed(1)}%</span></div>`;
  const html =
    `<div class="cs-fl-sw-lbl">Callers</div>${up || emptyDiv('Root frame')}${mid}` +
    `<div class="cs-fl-sw-lbl">Callees</div>${dn || emptyDiv('Leaf frame')}`;
  return { html, sandwich: sw };
}

export function renderFlameBody(root: FlameNode, opts: FlameViewRenderOptions = {}): FlameBodyResult {
  const view: FlameView = opts.view ?? opts.direction ?? 'icicle';
  const unit = opts.unit ?? 'samples';
  const pack = (html: string, layout: FlameLayout | null, sandwich: FlameSandwich | null): FlameBodyResult => {
    const u = sandwich?.callers;
    const d = sandwich?.callees;
    return {
      html,
      layout,
      sandwich,
      view,
      total: sandwich ? sandwich.totalValue : (layout?.totalValue ?? 0),
      hasQ: u && d ? u.hasQuery || d.hasQuery : Boolean(layout?.hasQuery),
      mPct: u && d ? Math.max(u.matchedPct, d.matchedPct) : (layout?.matchedPct ?? 0),
      mVal: u && d ? Math.max(u.matchedValue, d.matchedValue) : (layout?.matchedValue ?? 0)
    };
  };
  if (view === 'table') {
    const html = renderFlameTable(root, {
      sortBy: opts.tableSort ?? 'self',
      query: opts.query,
      unit,
      emptyText: opts.emptyText,
      formatValue: opts.formatValue
    });
    return pack(html, layoutFlame(root, { ...opts, focusId: null }), null);
  }
  if (view === 'sandwich') {
    const { html, sandwich } = renderFlameSandwich(root, opts);
    return pack(html, sandwich?.callees ?? null, sandwich);
  }
  const layout = layoutFlame(root, opts);
  const stageOpts = {
    direction: (view === 'flame' ? 'flame' : 'icicle') as 'flame' | 'icicle',
    rowHeight: safeRowHeight(opts.rowHeight),
    labelMinWidthPct: opts.labelMinWidthPct ?? 4.5,
    unit,
    formatValue: opts.formatValue,
    nativeTitle: opts.nativeTitle
  };
  const html = layout.frames.length
    ? renderFlameStage(layout, stageOpts)
    : emptyDiv(escapeHtml(opts.emptyText ?? 'No profiling samples'));
  return pack(html, layout, null);
}

export function renderFlameViewSSR(root: FlameNode, opts: FlameViewRenderOptions = {}): string {
  const r = renderFlameBody(root, opts);
  return wrapFlameShell(
    r.html,
    r.total,
    opts,
    opts.inlineStyles === false ? '' : FLAME_BASE_CSS + FLAME_UI_CSS,
    r.hasQ ? ` · Matched: ${r.mPct.toFixed(1)}%` : ''
  );
}
