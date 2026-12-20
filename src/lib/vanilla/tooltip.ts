import { safeColor } from '../core/escape.js';
import { formatDelta } from '../core/format.js';
import { fmtCoord } from '../core/num.js';
import { seriesColor } from '../core/palette.js';
import { formatX } from '../core/plot-model.js';
import { syncPortalTheme } from '../core/portal-theme.js';
import { computeTooltipPosition } from '../core/tooltip-pos.js';
import type { ChartSpec, SeriesSpec, TooltipContext } from '../core/types.js';

export interface PortalTooltip {
  show(ctx: TooltipContext, x: number, y: number, spec: ChartSpec): void;
  hide(): void;
  destroy(): void;
}

interface TipRow {
  series: SeriesSpec;
  color?: string;
  y: number;
  deltaPct?: number | null;
}

const mk = (tag: string, css: string, text?: string): HTMLElement => {
  const n = document.createElement(tag);
  if (css) n.style.cssText = css;
  if (text !== undefined) n.textContent = text;
  return n;
};

const fmtY = (v: number, s: SeriesSpec, spec: ChartSpec): string =>
  spec.formatTooltipValue ? spec.formatTooltipValue(v, s) : spec.formatY ? spec.formatY(v) : fmtCoord(v);

const row = (it: TipRow, idx: number, spec: ChartSpec): HTMLElement => {
  const s = it.series;
  const r = mk('div', 'display:flex;align-items:center;gap:6px;white-space:nowrap');
  const sw = s.color?.trim() ? safeColor(s.color, '') : seriesColor(idx, it.color);
  if (sw) {
    r.append(
      mk('span', `width:8px;height:8px;border-radius:2px;flex:none;background-color:${sw.replace(/,\s+/g, ',')}`)
    );
  }
  r.append(mk('span', 'opacity:.8', s.label ?? s.id), mk('strong', 'margin-left:auto', fmtY(it.y, s, spec)));
  if (it.deltaPct != null) r.append(mk('span', 'font-size:11px', formatDelta(it.deltaPct)));
  return r;
};

export function createPortalTooltip(hostEl?: Element | null): PortalTooltip {
  const el = Object.assign(mk('div', ''), { className: 'cs-tip', hidden: true });
  el.setAttribute('role', 'tooltip');
  document.body.appendChild(el);
  let dead = false;

  return {
    show(ctx, x, y, spec): void {
      if (dead) return;
      syncPortalTheme(el, hostEl);
      if (spec.tooltip) {
        const out = spec.tooltip(ctx);
        if (typeof out === 'string') el.textContent = out;
        else el.replaceChildren(out);
      } else {
        const xTxt = formatX(spec, ctx.x, ctx.x instanceof Date ? ctx.x.toISOString() : String(ctx.x));
        const frag = document.createDocumentFragment();
        frag.append(mk('div', 'font-weight:600;margin-bottom:3px;white-space:nowrap', xTxt));
        const items: ReadonlyArray<TipRow> = ctx.mode === 'point' ? [ctx] : ctx.items;
        for (let i = 0; i < items.length; i++) frag.append(row(items[i], i, spec));
        if (ctx.mode === 'slice' && ctx.missing.length) {
          frag.append(mk('div', 'opacity:.65;font-size:11px;margin-top:2px', `Missing: ${ctx.missing.join(', ')}`));
        }
        el.replaceChildren(frag);
      }
      el.hidden = false;
      const r = el.getBoundingClientRect();
      const pos = computeTooltipPosition(
        { left: x, top: y, width: 0, height: 0 },
        { width: r.width || 140, height: r.height || 48 },
        { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight },
        8
      );
      el.style.left = `${pos.left}px`;
      el.style.top = `${pos.top}px`;
    },
    hide(): void {
      if (!dead) el.hidden = true;
    },
    destroy(): void {
      if (dead) return;
      dead = true;
      el.remove();
    }
  };
}
