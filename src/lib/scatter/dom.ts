import { safeColor } from '../core/escape.js';
import { resolveGrid } from '../core/grid.js';
import type { PlottedScatterPoint, ScatterLayout } from '../core/pareto.js';
import type { MountScatterOptions } from './mount.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const hEl = <K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

export const sEl = <K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs?: Record<string, string | number | undefined>
): SVGElementTagNameMap[K] => {
  const n = doc.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined) n.setAttribute(k, String(v));
    }
  }
  return n;
};

export const diamondPts = (cx: number, cy: number, r: number): string => {
  const d = r * 1.35;
  return `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
};

export interface ScatterDomRefs {
  root: HTMLDivElement;
  plot: HTMLDivElement;
  svg: SVGSVGElement;
  keys: HTMLDivElement;
  famKey: HTMLSpanElement;
  paretoLine: SVGPolylineElement | null;
  famLine: SVGPolylineElement;
  ptEls: Map<string, SVGElement>;
  lblEls: Map<string, HTMLSpanElement>;
  trajEls: Map<string, SVGPolylineElement>;
  legBtns: Map<string, HTMLButtonElement>;
}

export interface ScatterDomCallbacks {
  fmtX: (v: number) => string;
  fmtY: (v: number) => string;
  signal: AbortSignal;
  onClear: () => void;
  onLegendClick: (group: string) => void;
  onLegendHover: (group: string | null) => void;
  onPointEnter: (item: PlottedScatterPoint, e: PointerEvent) => void;
  onPointMove: (item: PlottedScatterPoint, e: PointerEvent) => void;
  onPointLeave: () => void;
  onPointFocus: (item: PlottedScatterPoint, node: SVGElement) => void;
  onPointClick: (item: PlottedScatterPoint) => void;
}

function buildKeyBar(
  doc: Document,
  layout: ScatterLayout,
  opts: MountScatterOptions,
  pLabel: string,
  pColor: string
): { keys: HTMLDivElement; famKey: HTMLSpanElement } {
  const keys = hEl(doc, 'div', 'cs-sc-keys');
  const lZones = layout.zones.filter((z) => z.label && z.labelPosition === 'legend');
  const lTraj = layout.trajectories.filter((t) => t.label);
  const hasPareto = Boolean(opts.pareto && layout.paretoPath);
  for (const z of lZones) {
    const item = hEl(doc, 'span', 'cs-sc-key');
    const box = hEl(doc, 'span', 'cs-sc-qbox');
    box.style.cssText =
      `background:${z.color};opacity:${Math.max(0.25, z.opacity * 2)};` +
      `border-color:${z.borderColor};border-style:${z.borderStyle === 'dashed' ? 'dashed' : 'solid'}`;
    item.append(box, doc.createTextNode(z.label));
    keys.append(item);
  }
  for (const tr of lTraj) {
    const item = hEl(doc, 'span', 'cs-sc-key');
    const ln = hEl(doc, 'span', 'cs-sc-tline');
    ln.style.borderTop = `2px ${tr.dashed ? 'dashed' : 'solid'} ${tr.color}`;
    item.append(ln, doc.createTextNode(tr.label));
    keys.append(item);
  }
  const famKey = hEl(doc, 'span', 'cs-sc-key');
  famKey.hidden = true;
  famKey.append(hEl(doc, 'span', 'cs-sc-fline'), doc.createTextNode(''));
  keys.append(famKey);
  if (hasPareto) {
    const item = hEl(doc, 'span', 'cs-sc-key');
    const ln = hEl(doc, 'span', 'cs-sc-pline');
    ln.style.borderTopColor = pColor;
    item.append(ln, doc.createTextNode(pLabel));
    keys.append(item);
  }
  const hasStatic = lZones.length > 0 || lTraj.length > 0 || hasPareto;
  if (hasStatic) keys.dataset.hasStatic = '1';
  keys.hidden = !hasStatic;
  return { keys, famKey };
}

function appendZonesAndGrid(
  doc: Document,
  plot: HTMLDivElement,
  layout: ScatterLayout,
  opts: MountScatterOptions
): void {
  for (const z of layout.zones) {
    const cls = z.borderStyle !== 'none' ? `cs-sc-quad is-${z.borderStyle}` : 'cs-sc-quad';
    const qEl = hEl(doc, 'div', cls);
    qEl.setAttribute('aria-hidden', 'true');
    qEl.style.cssText = `left:${z.left}%;top:${z.top}%;width:${z.width}%;height:${z.height}%`;
    qEl.style.borderColor = z.borderColor;
    const bg = hEl(doc, 'span', 'cs-sc-quad-bg');
    bg.style.cssText = `background:${z.color};opacity:${z.opacity}`;
    qEl.append(bg);
    if ((z.label || z.subtitle) && z.labelPosition !== 'legend') {
      const lbl = hEl(doc, 'div', `cs-sc-quad-lbl pos-${z.labelPosition}`);
      if (z.label) {
        const ttl = hEl(doc, 'span', 'cs-sc-quad-title', z.label);
        ttl.style.color = z.borderColor;
        lbl.append(ttl);
      }
      if (z.subtitle) lbl.append(hEl(doc, 'span', 'cs-sc-quad-sub', z.subtitle));
      qEl.append(lbl);
    }
    plot.append(qEl);
  }
  const grid = resolveGrid(opts.grid, undefined, undefined, undefined);
  const gColor = grid.color ? safeColor(grid.color, '') : '';
  if (grid.horizontal) {
    for (const tk of layout.yTicks) {
      const gh = hEl(doc, 'span', grid.dashed ? 'cs-sc-gh is-dash' : 'cs-sc-gh');
      gh.setAttribute('aria-hidden', 'true');
      gh.style.top = `${tk.pct}%`;
      if (gColor) gh.style.borderTopColor = gColor;
      plot.append(gh);
    }
  }
  if (grid.vertical) {
    for (const tk of layout.xTicks) {
      const gv = hEl(doc, 'span', 'cs-sc-gv');
      gv.setAttribute('aria-hidden', 'true');
      gv.style.left = `${tk.pct}%`;
      if (gColor) gv.style.borderLeftColor = gColor;
      plot.append(gv);
    }
  }
}

export function buildScatterDom(
  doc: Document,
  layout: ScatterLayout,
  opts: MountScatterOptions,
  cb: ScatterDomCallbacks
): ScatterDomRefs {
  const sig = { signal: cb.signal };
  const root = hEl(doc, 'div', `cs-root cs-scatter-chart ${opts.className ?? ''}`.trim());
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', opts.ariaLabel ?? 'Scatter chart');

  const pObj = typeof opts.pareto === 'object' ? opts.pareto : null;
  const pLabel = pObj?.label || 'Pareto line';
  const pColor = pObj?.color ? safeColor(pObj.color, 'var(--cs-text, #0f172a)') : 'var(--cs-text, #0f172a)';
  const { keys, famKey } = buildKeyBar(doc, layout, opts, pLabel, pColor);
  root.append(keys);

  const legBtns = new Map<string, HTMLButtonElement>();
  if (opts.showLegend !== false && layout.groups.length > 0) {
    const leg = hEl(doc, 'div', 'cs-sc-legend');
    for (const grp of layout.groups) {
      const btn = hEl(doc, 'button', 'cs-sc-leg-btn');
      btn.type = 'button';
      const dot = hEl(doc, 'span', 'cs-sc-dot');
      dot.style.background = grp.color;
      btn.append(dot, hEl(doc, 'span', undefined, grp.name));
      btn.addEventListener('click', () => cb.onLegendClick(grp.name), sig);
      btn.addEventListener('pointerenter', () => cb.onLegendHover(grp.name), sig);
      btn.addEventListener('pointerleave', () => cb.onLegendHover(null), sig);
      legBtns.set(grp.name, btn);
      leg.append(btn);
    }
    root.append(leg);
  }

  const height = opts.height ?? 380;
  const frame = hEl(doc, 'div', 'cs-sc-frame');
  frame.style.height = `${height}px`;
  frame.style.padding = `14px 18px ${opts.xLabel ? 42 : 28}px ${opts.yLabel ? 56 : 46}px`;
  if (opts.yLabel) frame.append(hEl(doc, 'span', 'cs-sc-ylabel', opts.yLabel));

  const plot = hEl(doc, 'div', 'cs-sc-plot');
  appendZonesAndGrid(doc, plot, layout, opts);

  const svg = sEl(doc, 'svg', { class: 'cs-sc-svg', role: 'presentation' });
  svg.addEventListener('click', cb.onClear, sig);

  let paretoLine: SVGPolylineElement | null = null;
  if (opts.pareto && layout.paretoPath) {
    paretoLine = sEl(doc, 'polyline', {
      class: 'cs-sc-pareto',
      fill: 'none',
      stroke: pColor,
      'stroke-width': 1.6,
      'stroke-dasharray': '2 5',
      'stroke-linecap': 'round'
    });
    svg.append(paretoLine);
  }

  const trajEls = new Map<string, SVGPolylineElement>();
  for (const tr of layout.trajectories) {
    const trEl = sEl(doc, 'polyline', {
      class: 'cs-sc-traj',
      'data-trajectory': tr.id,
      fill: 'none',
      stroke: tr.color,
      'stroke-width': tr.strokeWidth,
      'stroke-dasharray': tr.dashed ? '6 4' : undefined,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    });
    trajEls.set(tr.id, trEl);
    svg.append(trEl);
  }

  const famLine = sEl(doc, 'polyline', {
    class: 'cs-sc-family',
    fill: 'none',
    'stroke-width': 1.8,
    'stroke-opacity': 0.72
  });
  famLine.style.display = 'none';
  svg.append(famLine);

  const ptEls = new Map<string, SVGElement>();
  for (const item of layout.points) {
    const tag = item.shape === 'diamond' ? 'polygon' : item.shape === 'square' ? 'rect' : 'circle';
    const node = sEl(doc, tag, {
      'data-id': item.point.id,
      'data-pareto': item.isPareto ? 'true' : undefined,
      'data-shape': item.shape,
      rx: item.shape === 'square' ? 1.2 : undefined,
      fill: item.hollow ? 'var(--cs-bg, #ffffff)' : item.color,
      role: 'button',
      tabindex: 0,
      'aria-label': `${item.point.label}: ${cb.fmtX(item.point.x)}, ${cb.fmtY(item.point.y)}`
    });
    node.addEventListener('pointerenter', (e) => cb.onPointEnter(item, e as PointerEvent), sig);
    node.addEventListener('pointermove', (e) => cb.onPointMove(item, e as PointerEvent), sig);
    node.addEventListener('pointerleave', cb.onPointLeave, sig);
    node.addEventListener('focus', () => cb.onPointFocus(item, node), sig);
    node.addEventListener('blur', cb.onPointLeave, sig);
    node.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        cb.onPointClick(item);
      },
      sig
    );
    node.addEventListener(
      'keydown',
      (e) => {
        const ke = e as KeyboardEvent;
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          cb.onPointClick(item);
        } else if (ke.key === 'Escape') cb.onClear();
      },
      sig
    );
    ptEls.set(item.point.id, node);
    svg.append(node);
  }
  plot.append(svg);

  const lblEls = new Map<string, HTMLSpanElement>();
  if (opts.showLabels !== false) {
    const labels = hEl(doc, 'div', 'cs-sc-labels');
    labels.setAttribute('aria-hidden', 'true');
    for (const item of layout.points) {
      const cls = ['cs-sc-lbl', `pos-${item.labelPos}`, item.point.pinLabel ? 'is-pinned' : '']
        .filter(Boolean)
        .join(' ');
      const lbl = hEl(doc, 'span', cls, item.point.label);
      lbl.style.cssText = `left:${item.xPct}%;top:${item.yPct}%`;
      lblEls.set(item.point.id, lbl);
      labels.append(lbl);
    }
    plot.append(labels);
  }

  const ay = hEl(doc, 'div', 'cs-sc-ay');
  ay.setAttribute('aria-hidden', 'true');
  for (const tk of layout.yTicks) {
    const ty = hEl(doc, 'span', 'cs-sc-ty', cb.fmtY(tk.value));
    ty.style.top = `${tk.pct}%`;
    ay.append(ty);
  }
  const ax = hEl(doc, 'div', 'cs-sc-ax');
  ax.setAttribute('aria-hidden', 'true');
  for (const tk of layout.xTicks) {
    const tx = hEl(doc, 'span', 'cs-sc-tx', cb.fmtX(tk.value));
    tx.style.left = `${tk.pct}%`;
    ax.append(tx);
  }
  if (opts.xLabel) ax.append(hEl(doc, 'span', 'cs-sc-xlabel', opts.xLabel));

  plot.append(ay, ax);
  frame.append(plot);
  root.append(frame);
  return { root, plot, svg, keys, famKey, paretoLine, famLine, ptEls, lblEls, trajEls, legBtns };
}

export function fillScatterTip(
  doc: Document,
  tipEl: HTMLElement,
  item: PlottedScatterPoint,
  opts: MountScatterOptions,
  fmtX: (v: number) => string,
  fmtY: (v: number) => string
): void {
  if (opts.tooltip) {
    const out = opts.tooltip(item.point, item);
    if (typeof out === 'string') tipEl.textContent = out;
    else tipEl.replaceChildren(out);
    return;
  }
  const frag = doc.createDocumentFragment();
  const head = hEl(doc, 'div', 'cs-sc-tip-head');
  const dot = hEl(doc, 'span', 'cs-sc-dot');
  dot.style.background = item.color;
  head.append(dot, hEl(doc, 'strong', undefined, item.point.label));
  const rx = hEl(doc, 'div', 'cs-sc-tip-row');
  rx.append(hEl(doc, 'span', undefined, opts.xLabel || 'X'), hEl(doc, 'strong', undefined, fmtX(item.point.x)));
  const ry = hEl(doc, 'div', 'cs-sc-tip-row');
  ry.append(hEl(doc, 'span', undefined, opts.yLabel || 'Y'), hEl(doc, 'strong', undefined, fmtY(item.point.y)));
  frag.append(head, rx, ry);
  tipEl.replaceChildren(frag);
}
