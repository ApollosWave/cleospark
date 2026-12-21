import { formatSI } from '../core/format.js';
import type { GridProp } from '../core/grid.js';
import {
  computeScatterLayout,
  type PlottedScatterPoint,
  type ScatterLayout,
  type ScatterLayoutOptions,
  type ScatterPoint
} from '../core/pareto.js';
import { syncPortalTheme } from '../core/portal-theme.js';
import { computeTooltipPosition } from '../core/tooltip-pos.js';
import { buildScatterDom, diamondPts, fillScatterTip, hEl, type ScatterDomRefs } from './dom.js';
import { ensureScatterStyles } from './styles.js';

export interface MountScatterOptions extends ScatterLayoutOptions {
  points: ReadonlyArray<ScatterPoint>;
  xLabel?: string;
  yLabel?: string;
  formatX?: (value: number) => string;
  formatY?: (value: number) => string;
  grid?: GridProp;
  showLabels?: boolean;
  showLegend?: boolean;
  height?: number;
  ariaLabel?: string;
  emptyText?: string;
  selectedId?: string | null;
  activeFamily?: string | null;
  activeGroup?: string | null;
  portalTarget?: HTMLElement;
  tooltip?: (point: ScatterPoint, meta: PlottedScatterPoint) => string | HTMLElement;
  onPointClick?: (point: ScatterPoint | null, meta: PlottedScatterPoint | null) => void;
  onPointHover?: (point: ScatterPoint | null, meta: PlottedScatterPoint | null) => void;
  className?: string;
}

export interface ScatterHandle {
  update(next: MountScatterOptions): void;
  setSelected(id: string | null): void;
  setActiveFamily(family: string | null): void;
  setActiveGroup(group: string | null): void;
  destroy(): void;
}

const fmtDef = (v: number): string => (Math.abs(v) >= 1000 ? formatSI(v) : String(v));

export function mountScatter(el: HTMLElement, init: MountScatterOptions): ScatterHandle {
  const doc = el.ownerDocument;
  ensureScatterStyles(el);

  let opts = init;
  let layout: ScatterLayout;
  let refs: ScatterDomRefs | null = null;
  let plotW = 640;
  let plotH = 320;
  let hoveredId: string | null = null;
  let hoveredGroup: string | null = null;
  let selectedId: string | null = init.selectedId ?? null;
  let activeFamily: string | null = init.activeFamily ?? null;
  let activeGroup: string | null = init.activeGroup ?? null;
  let pointer: { x: number; y: number } | null = null;
  let dead = false;
  let ac = new AbortController();
  let ro: ResizeObserver | null = null;

  const tipEl = hEl(doc, 'div', 'cs-tip cs-sc-tip');
  tipEl.setAttribute('role', 'tooltip');
  tipEl.hidden = true;

  const fmtX = (v: number): string => (opts.formatX ? opts.formatX(v) : fmtDef(v));
  const fmtY = (v: number): string => (opts.formatY ? opts.formatY(v) : fmtDef(v));
  const toX = (pct: number): number => (pct / 100) * plotW;
  const toY = (pct: number): number => (pct / 100) * plotH;

  const getFocus = () => {
    const hov = hoveredId ? (layout.points.find((p) => p.point.id === hoveredId) ?? null) : null;
    const fam = hov ? (hov.point.family ?? null) : activeFamily;
    const grp = hov ? null : (hoveredGroup ?? activeGroup);
    return { hov, fam, grp, any: Boolean(hov || fam || grp) };
  };

  const isHi = (item: PlottedScatterPoint, f: ReturnType<typeof getFocus>): boolean => {
    if (!f.any) return true;
    if (f.hov) {
      if (item.point.id === f.hov.point.id) return true;
      return Boolean(f.hov.point.family && item.point.family === f.hov.point.family);
    }
    if (f.grp) return item.point.group === f.grp;
    if (f.fam) return item.point.family === f.fam;
    return false;
  };

  const hideTip = (): void => {
    tipEl.hidden = true;
  };

  const showTip = (item: PlottedScatterPoint): void => {
    if (dead || !pointer) return;
    const target = opts.portalTarget ?? doc.body;
    if (tipEl.parentElement !== target) target.appendChild(tipEl);
    syncPortalTheme(tipEl, refs?.root ?? el);
    fillScatterTip(doc, tipEl, item, opts, fmtX, fmtY);
    tipEl.hidden = false;
    const tr = tipEl.getBoundingClientRect();
    const pos = computeTooltipPosition(
      { left: pointer.x, top: pointer.y, width: 0, height: 0 },
      { width: tr.width || 170, height: tr.height || 64 },
      { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight },
      10
    );
    tipEl.style.left = `${pos.left}px`;
    tipEl.style.top = `${pos.top}px`;
  };

  const updateGeom = (): void => {
    if (!refs) return;
    refs.svg.setAttribute('viewBox', `0 0 ${plotW} ${plotH}`);
    if (refs.paretoLine) {
      const pts = layout.points
        .filter((p) => p.isPareto)
        .sort((a, b) => a.xPct - b.xPct)
        .map((p) => `${toX(p.xPct)},${toY(p.yPct)}`)
        .join(' ');
      refs.paretoLine.setAttribute('points', pts);
    }
    for (const tr of layout.trajectories) {
      const trEl = refs.trajEls.get(tr.id);
      if (trEl) trEl.setAttribute('points', tr.points.map((p) => `${toX(p.xPct)},${toY(p.yPct)}`).join(' '));
    }
    for (const item of layout.points) {
      const node = refs.ptEls.get(item.point.id);
      if (!node) continue;
      const cx = toX(item.xPct);
      const cy = toY(item.yPct);
      const sel = selectedId === item.point.id;
      const hov = hoveredId === item.point.id;
      const r = item.radius + (sel ? 2.2 : hov ? 1.5 : 0);
      if (item.shape === 'diamond') node.setAttribute('points', diamondPts(cx, cy, r));
      else if (item.shape === 'square') {
        node.setAttribute('x', String(cx - r));
        node.setAttribute('y', String(cy - r));
        node.setAttribute('width', String(r * 2));
        node.setAttribute('height', String(r * 2));
      } else {
        node.setAttribute('cx', String(cx));
        node.setAttribute('cy', String(cy));
        node.setAttribute('r', String(r));
      }
    }
    const f = getFocus();
    const famEntry = f.fam ? layout.families[f.fam] : null;
    if (famEntry && famEntry.points.length >= 2) {
      refs.famLine.setAttribute('points', famEntry.points.map((p) => `${toX(p.xPct)},${toY(p.yPct)}`).join(' '));
      refs.famLine.setAttribute('stroke', famEntry.color);
      refs.famLine.style.display = '';
    } else refs.famLine.style.display = 'none';
    if (f.fam && famEntry) {
      const sw = refs.famKey.firstElementChild as HTMLElement | null;
      if (sw) sw.style.background = famEntry.color;
      if (refs.famKey.lastChild) refs.famKey.lastChild.textContent = f.fam;
      refs.famKey.hidden = false;
      refs.keys.hidden = false;
    } else {
      refs.famKey.hidden = true;
      refs.keys.hidden = !refs.keys.dataset.hasStatic;
    }
  };

  const syncVisual = (): void => {
    if (!refs) return;
    const f = getFocus();
    for (const item of layout.points) {
      const hi = isHi(item, f);
      const sel = selectedId === item.point.id;
      const hov = hoveredId === item.point.id;
      const node = refs.ptEls.get(item.point.id);
      if (node) {
        const cls = ['cs-sc-pt', hi ? 'is-hi' : 'is-dim', item.hollow ? 'is-hollow' : '', sel ? 'is-selected' : ''];
        node.setAttribute('class', cls.filter(Boolean).join(' '));
        node.setAttribute('fill-opacity', String(item.hollow ? (hi ? 1 : 0.45) : hi ? 0.94 : 0.22));
        node.setAttribute('stroke', item.hollow ? item.color : sel ? 'var(--cs-text, #0f172a)' : 'var(--cs-bg, #fff)');
        node.setAttribute('stroke-opacity', String(hi || sel ? 1 : 0.25));
        node.setAttribute('stroke-width', String(sel ? (item.hollow ? 2.8 : 2.4) : item.hollow ? 2 : 1.5));
        if (sel) node.setAttribute('data-selected', 'true');
        else node.removeAttribute('data-selected');
        node.setAttribute('aria-pressed', String(sel));
      }
      const lbl = refs.lblEls.get(item.point.id);
      if (lbl) {
        lbl.hidden = !((f.any && hi) || sel || item.showDefaultLabel);
        lbl.classList.toggle('is-dim', f.any && !hi && !sel);
        lbl.classList.toggle('is-active', hov || sel);
      }
    }
    for (const tr of layout.trajectories) {
      const trEl = refs.trajEls.get(tr.id);
      if (trEl) {
        const active = !f.any || tr.points.some((p) => isHi(p, f));
        trEl.setAttribute('stroke-opacity', String(active ? 0.92 : 0.22));
      }
    }
    for (const [name, btn] of refs.legBtns) {
      btn.classList.toggle('is-active', f.grp === name);
      btn.classList.toggle('is-dim', Boolean(f.grp && f.grp !== name));
    }
    updateGeom();
    if (f.hov) showTip(f.hov);
    else hideTip();
  };

  const onPointClick = (item: PlottedScatterPoint): void => {
    if (opts.onPointClick) {
      selectedId = selectedId === item.point.id ? null : item.point.id;
      syncVisual();
      opts.onPointClick(selectedId ? item.point : null, selectedId ? item : null);
      return;
    }
    if (item.point.family) {
      activeGroup = null;
      activeFamily = activeFamily === item.point.family ? null : item.point.family;
    } else if (item.point.group) {
      activeFamily = null;
      activeGroup = activeGroup === item.point.group ? null : item.point.group;
    }
    syncVisual();
  };

  const onClear = (): void => {
    const hadSel = selectedId !== null;
    selectedId = null;
    activeFamily = null;
    activeGroup = null;
    syncVisual();
    if (hadSel) opts.onPointClick?.(null, null);
  };

  const render = (): void => {
    ac.abort();
    ac = new AbortController();
    ro?.disconnect();
    ro = null;

    layout = computeScatterLayout(opts.points, opts);
    if (hoveredId && !layout.points.some((p) => p.point.id === hoveredId)) {
      hoveredId = null;
      pointer = null;
    }
    if (selectedId && !layout.points.some((p) => p.point.id === selectedId)) selectedId = null;

    if (layout.points.length === 0) {
      refs = null;
      const root = hEl(doc, 'div', `cs-root cs-scatter-chart ${opts.className ?? ''}`.trim());
      root.setAttribute('role', 'group');
      root.setAttribute('aria-label', opts.ariaLabel ?? 'Scatter chart');
      const empty = hEl(doc, 'div', 'cs-sc-empty', opts.emptyText ?? 'No scatter points');
      empty.style.height = `${opts.height ?? 380}px`;
      root.append(empty);
      el.replaceChildren(root);
      hideTip();
      return;
    }

    refs = buildScatterDom(doc, layout, opts, {
      fmtX,
      fmtY,
      signal: ac.signal,
      onClear,
      onLegendClick: (g) => {
        activeFamily = null;
        activeGroup = activeGroup === g ? null : g;
        syncVisual();
      },
      onLegendHover: (g) => {
        hoveredGroup = g;
        syncVisual();
      },
      onPointEnter: (item, e) => {
        hoveredId = item.point.id;
        pointer = { x: e.clientX, y: e.clientY };
        syncVisual();
        opts.onPointHover?.(item.point, item);
      },
      onPointMove: (item, e) => {
        pointer = { x: e.clientX, y: e.clientY };
        showTip(item);
      },
      onPointLeave: () => {
        hoveredId = null;
        pointer = null;
        syncVisual();
        opts.onPointHover?.(null, null);
      },
      onPointFocus: (item, node) => {
        hoveredId = item.point.id;
        const r = node.getBoundingClientRect();
        pointer = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        syncVisual();
        opts.onPointHover?.(item.point, item);
      },
      onPointClick
    });
    el.replaceChildren(refs.root);

    const rect = refs.plot.getBoundingClientRect();
    if (rect.width > 0) plotW = rect.width;
    if (rect.height > 0) plotH = rect.height;

    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(([entry]) => {
        const nw = entry?.contentRect.width ?? 0;
        const nh = entry?.contentRect.height ?? 0;
        if ((nw > 0 && nw !== plotW) || (nh > 0 && nh !== plotH)) {
          if (nw > 0) plotW = nw;
          if (nh > 0) plotH = nh;
          updateGeom();
        }
      });
      ro.observe(refs.plot);
    }
    syncVisual();
  };

  render();

  return {
    update(next: MountScatterOptions): void {
      if (dead) return;
      opts = next;
      if (next.selectedId !== undefined) selectedId = next.selectedId;
      if (next.activeFamily !== undefined) activeFamily = next.activeFamily;
      if (next.activeGroup !== undefined) activeGroup = next.activeGroup;
      render();
    },
    setSelected(id: string | null): void {
      if (dead) return;
      selectedId = id;
      syncVisual();
    },
    setActiveFamily(family: string | null): void {
      if (dead) return;
      activeGroup = null;
      activeFamily = family;
      syncVisual();
    },
    setActiveGroup(group: string | null): void {
      if (dead) return;
      activeFamily = null;
      activeGroup = group;
      syncVisual();
    },
    destroy(): void {
      if (dead) return;
      dead = true;
      ac.abort();
      ro?.disconnect();
      ro = null;
      tipEl.remove();
      el.innerHTML = '';
    }
  };
}
