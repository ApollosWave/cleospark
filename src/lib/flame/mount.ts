import { escapeHtml } from '../core/escape.js';
import { isFin } from '../core/num.js';
import type { FlameLayout, FlameLayoutFrame, FlameNode, FlameTableSort, FlameView } from '../core/presets/flame.js';
import type { FlameSandwich } from '../core/presets/flame-views.js';
import { computeTooltipPosition } from '../core/tooltip-pos.js';
import { fmtValPct, formatFlameValue, frameLocation } from './render.js';
import { renderFlameBody, type FlameViewRenderOptions } from './render-views.js';
import { ensureFlameStyles } from './styles.js';

export interface MountFlameOptions extends FlameViewRenderOptions {
  showToolbar?: boolean;
  portalTarget?: HTMLElement;
  onZoomChange?: (focusId: string | null, frame: FlameLayoutFrame | null) => void;
  onSearchChange?: (query: string, matchedPct: number, matchedValue: number) => void;
  onViewChange?: (view: FlameView) => void;
  onHover?: (frame: FlameLayoutFrame | null) => void;
}

export interface FlameHandle {
  update(nextRoot: FlameNode, nextOpts?: Partial<MountFlameOptions>): void;
  zoomTo(id: string | null): void;
  setQuery(query: string): void;
  setView(view: FlameView): void;
  destroy(): void;
}

const VIEWS: readonly FlameView[] = ['icicle', 'flame', 'table', 'sandwich'];

export function mountFlameGraph(el: HTMLElement, initRoot: FlameNode, initOpts: MountFlameOptions = {}): FlameHandle {
  const doc = el.ownerDocument;
  const win = doc.defaultView ?? window;
  ensureFlameStyles(el);
  const setA = (n: Element, k: string, v: string) => n.setAttribute(k, v);

  let rootNode = initRoot;
  let opts: MountFlameOptions = { ...initOpts };
  let focusId: string | null = initOpts.focusId ?? null;
  let query = initOpts.query ?? '';
  let view: FlameView = initOpts.view ?? initOpts.direction ?? 'icicle';
  let tableSort: FlameTableSort = initOpts.tableSort ?? 'self';
  let sandwichTarget: string | null = initOpts.sandwichTarget ?? null;
  let userSandwich = Boolean(initOpts.sandwichTarget);
  let width = Math.round(el.getBoundingClientRect().width) || 640;
  let layout: FlameLayout | null = null;
  let sandwich: FlameSandwich | null = null;
  let frames = new Map<string, FlameLayoutFrame>();
  let hoveredId: string | null = null;
  let mPct = 0;
  let mVal = 0;
  let dead = false;
  const ac = new AbortController();
  const isGraph = () => view === 'icicle' || view === 'flame';

  const shell = doc.createElement('div');
  shell.className = 'cs-root cs-flame';
  setA(shell, 'role', 'region');
  const tabsHtml = VIEWS.map(
    (id) =>
      `<button type="button" class="cs-fl-tab" role="tab" data-view="${id}">` +
      `${id[0].toUpperCase() + id.slice(1)}</button>`
  ).join('');
  shell.innerHTML =
    `<div class="cs-fl-bar-top"><div class="cs-fl-tabs" role="tablist" aria-label="Profile view">${tabsHtml}</div>` +
    '<div class="cs-fl-tools"><input type="search" class="cs-fl-search" placeholder="Search frames or /regex/" ' +
    'aria-label="Search frames"><button type="button" class="cs-fl-reset" hidden>Reset zoom</button></div></div>' +
    '<div class="cs-fl-readout"><span class="cs-fl-readout-main"></span><span class="cs-fl-readout-match">' +
    '</span></div><div class="cs-fl-body"></div>';
  el.replaceChildren(shell);

  const q = <T extends HTMLElement>(s: string) => shell.querySelector(s) as T;
  const toolbar = q('.cs-fl-bar-top');
  const tabBtns = VIEWS.map((id) => [id, q<HTMLButtonElement>(`[data-view="${id}"]`)] as const);
  const search = q<HTMLInputElement>('.cs-fl-search');
  search.value = query;
  const resetBtn = q<HTMLButtonElement>('.cs-fl-reset');
  const readout = q('.cs-fl-readout');
  const rMain = q('.cs-fl-readout-main');
  const rMatch = q('.cs-fl-readout-match');
  const body = q('.cs-fl-body');

  const tip = doc.createElement('div');
  tip.className = 'cs-tip cs-fl-tip';
  setA(tip, 'role', 'tooltip');
  tip.hidden = true;

  const hideTip = (): void => {
    tip.hidden = true;
    if (hoveredId !== null) {
      hoveredId = null;
      opts.onHover?.(null);
    }
  };

  const showTip = (f: FlameLayoutFrame, cx: number, cy: number): void => {
    if (dead) return;
    const target = opts.portalTarget ?? doc.body;
    if (tip.parentElement !== target) {
      ensureFlameStyles(target);
      target.append(tip);
    }
    if (hoveredId !== f.id) {
      hoveredId = f.id;
      for (const a of ['data-theme', 'data-chart-theme']) {
        const v = shell.closest(`[${a}]`)?.getAttribute(a);
        if (v) setA(tip, a, v);
        else tip.removeAttribute(a);
      }
      const u = opts.unit ?? 'samples';
      const loc = frameLocation(f.node);
      const row = (k: string, v: string) =>
        `<div class="cs-fl-tip-row"><span>${k}</span><strong>${escapeHtml(v)}</strong></div>`;
      tip.innerHTML =
        `<div class="cs-fl-tip-fn">${escapeHtml(f.node.name)}</div>` +
        (loc ? `<div class="cs-fl-tip-loc">${escapeHtml(loc)}</div>` : '') +
        row('Total', fmtValPct(f.value, f.totalPct, u, opts.formatValue)) +
        row('Self', fmtValPct(f.selfValue, f.selfPct, u, opts.formatValue)) +
        (opts.colorMode === 'diff' && isFin(f.node.diff)
          ? row('Diff', `${f.node.diff > 0 ? '+' : ''}${(f.node.diff * 100).toFixed(1)}%`)
          : '');
      opts.onHover?.(f);
    }
    tip.hidden = false;
    const tr = tip.getBoundingClientRect();
    const pos = computeTooltipPosition(
      { left: cx, top: cy, width: 0, height: 0 },
      { width: tr.width || 210, height: tr.height || 72 },
      { left: 0, top: 0, width: win.innerWidth, height: win.innerHeight },
      10
    );
    tip.style.left = `${pos.left}px`;
    tip.style.top = `${pos.top}px`;
  };

  const render = (notifyFocusDrop = false): void => {
    if (dead) return;
    shell.className = `cs-root cs-flame ${opts.className ?? ''}`.trim();
    setA(shell, 'aria-label', opts.ariaLabel ?? 'Flame graph');
    if (opts.theme === 'light' || opts.theme === 'dark') setA(shell, 'data-theme', opts.theme);
    else shell.removeAttribute('data-theme');

    toolbar.hidden = opts.showToolbar === false;
    readout.hidden = opts.showReadout === false;
    for (const [id, b] of tabBtns) {
      b.classList.toggle('is-active', id === view);
      setA(b, 'aria-selected', String(id === view));
    }
    if (search.value !== query) search.value = query;

    const prevFocus = focusId;
    const res = renderFlameBody(rootNode, {
      ...opts,
      focusId,
      query,
      view,
      tableSort,
      sandwichTarget,
      labelMinWidthPct: opts.labelMinWidthPct ?? (48 / Math.max(200, width)) * 100,
      inlineStyles: false,
      nativeTitle: false
    });
    layout = res.layout;
    sandwich = res.sandwich;
    if (sandwich) sandwichTarget = sandwich.targetName;
    if (isGraph()) focusId = layout?.focusId ?? null;

    body.innerHTML = res.html;
    frames = new Map();
    const list = sandwich ? [...sandwich.callers.frames, ...sandwich.callees.frames] : (layout?.frames ?? []);
    for (const f of list) frames.set(f.id, f);

    const activeFocus = isGraph() ? focusId : null;
    const focused = activeFocus ? (frames.get(activeFocus) ?? null) : null;
    resetBtn.hidden = !activeFocus;
    mPct = res.mPct;
    mVal = res.mVal;
    const detail = sandwich
      ? ` · Sandwich: ${sandwich.targetName} (${sandwich.targetPct.toFixed(1)}%)`
      : focused
        ? ` · Zoom: ${focused.node.name} (${focused.totalPct.toFixed(1)}%)`
        : '';
    rMain.textContent =
      res.total > 0 ? `Total: ${formatFlameValue(res.total, opts.unit ?? 'samples', opts.formatValue)}${detail}` : '';
    rMatch.textContent = res.hasQ && res.total > 0 ? `Matched: ${mPct.toFixed(1)}%` : '';
    hideTip();
    if (notifyFocusDrop && prevFocus && !focusId) opts.onZoomChange?.(null, null);
  };

  const focusFrameBtn = (id: string | null): void => {
    const btns = [...body.querySelectorAll<HTMLButtonElement>('.cs-fl-frame')];
    (id ? btns.find((b) => b.dataset.frameId === id) : btns[0])?.focus();
  };

  const setZoom = (nextId: string | null, restoreFocus = false): void => {
    if (dead) return;
    focusId = nextId;
    if (nextId) userSandwich = false;
    const switched = Boolean(nextId && !isGraph());
    if (switched) view = 'icicle';
    render();
    if (switched) opts.onViewChange?.(view);
    opts.onZoomChange?.(focusId, focusId ? (frames.get(focusId) ?? null) : null);
    if (restoreFocus) focusFrameBtn(focusId);
  };

  const setQueryState = (next: string): void => {
    if (dead) return;
    query = next;
    render();
    opts.onSearchChange?.(query, mPct, mVal);
  };

  const setViewState = (next: FlameView): void => {
    if (dead) return;
    view = next;
    if (next === 'sandwich' && focusId && !userSandwich) {
      sandwichTarget = frames.get(focusId)?.node.name ?? sandwichTarget;
    }
    render();
    opts.onViewChange?.(view);
  };

  const openSandwich = (name: string, focusAfter = false): void => {
    if (dead) return;
    sandwichTarget = name;
    userSandwich = true;
    if (view !== 'sandwich') setViewState('sandwich');
    else render();
    if (focusAfter) focusFrameBtn(null);
  };

  const on = <K extends keyof HTMLElementEventMap>(
    node: EventTarget,
    ev: K | 'scroll' | 'blur',
    fn: (e: HTMLElementEventMap[K]) => void,
    cap = false
  ) => node.addEventListener(ev, fn as EventListener, { signal: ac.signal, capture: cap, passive: cap });
  const hit = <T extends Element>(e: Event, sel: string) => (e.target as Element)?.closest<T>(sel);
  const hitBar = (e: Event) => hit<HTMLButtonElement>(e, '.cs-fl-frame');
  const hitFn = (e: Event) => hit<HTMLTableRowElement>(e, 'tr[data-table-fn]')?.dataset.tableFn;
  const frameOf = (bar: HTMLButtonElement | null | undefined) =>
    bar?.dataset.frameId ? frames.get(bar.dataset.frameId) : undefined;
  const activateBar = (bar: HTMLButtonElement, f: FlameLayoutFrame, focusAfter: boolean): void => {
    if (bar.dataset.stage) openSandwich(f.node.name, focusAfter);
    else setZoom(f.isRoot ? null : f.id, focusAfter);
  };

  on(search, 'input', () => setQueryState(search.value));
  on(body, 'dblclick', () => isGraph() && setZoom(null));
  on(body, 'pointerleave', hideTip);
  on(body, 'focusout', hideTip);
  on(body, 'focusin', (e) => {
    const bar = hitBar(e);
    const f = frameOf(bar);
    if (!bar || !f) return;
    const r = bar.getBoundingClientRect();
    showTip(f, r.left + r.width / 2, r.bottom);
  });
  on(body, 'pointermove', (e) => {
    const f = frameOf(hitBar(e));
    if (f) showTip(f, e.clientX, e.clientY);
    else hideTip();
  });
  on(win, 'scroll', hideTip, true);
  on(win, 'blur', hideTip);

  on(shell, 'click', (e) => {
    if (hit(e, '.cs-fl-reset')) return setZoom(null);
    const v = hit<HTMLButtonElement>(e, '[data-view]')?.dataset.view;
    if (v) return setViewState(v as FlameView);
    const sort = hit<HTMLButtonElement>(e, '[data-sort]')?.dataset.sort;
    if (sort) {
      tableSort = sort as FlameTableSort;
      return render();
    }
    const fn = hitFn(e);
    if (fn) return openSandwich(fn);
    const bar = hitBar(e);
    const f = frameOf(bar);
    if (bar && f) activateBar(bar, f, false);
  });
  on(shell, 'keydown', (e) => {
    if (e.key === 'Escape') {
      if (!(e.target === search && query) && focusId && isGraph()) {
        e.preventDefault();
        setZoom(null, true);
      } else if (query) {
        e.preventDefault();
        setQueryState('');
      }
      return;
    }
    const isAct = e.key === 'Enter' || e.key === ' ';
    const fn = hitFn(e);
    if (fn && isAct) {
      e.preventDefault();
      return openSandwich(fn, true);
    }
    const bar = hitBar(e);
    const cur = frameOf(bar);
    if (!bar || !cur) return;

    if (isAct) {
      e.preventDefault();
      return activateBar(bar, cur, true);
    }

    const stage = bar.dataset.stage;
    const sub = stage === 'callers' ? sandwich?.callers : stage === 'callees' ? sandwich?.callees : layout;
    if (!sub) return;
    const visible = stage ? sub.frames.filter((f) => f.depth > 0) : sub.frames;
    const inv = stage === 'callers' || view === 'flame';
    let next: FlameLayoutFrame | undefined;
    if (e.key === (inv ? 'ArrowDown' : 'ArrowUp')) {
      next = cur.parentId ? visible.find((f) => f.id === cur.parentId) : undefined;
    } else if (e.key === (inv ? 'ArrowUp' : 'ArrowDown')) {
      next = visible.filter((f) => f.parentId === cur.id).sort((a, b) => b.widthPct - a.widthPct)[0];
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const sibs = visible.filter((f) => f.depth === cur.depth).sort((a, b) => a.xPct - b.xPct);
      const idx = sibs.findIndex((f) => f.id === cur.id);
      if (idx >= 0) next = sibs[idx + (e.key === 'ArrowRight' ? 1 : -1)];
    }
    if (next) {
      e.preventDefault();
      focusFrameBtn(next.id);
    }
  });

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver((es) => {
      const nw = Math.round(es[0]?.contentRect.width ?? 0);
      if (!dead && nw > 0 && Math.abs(nw - width) >= 12) {
        width = nw;
        render();
      }
    });
    ro.observe(el);
  }

  render();

  return {
    update(nextRoot: FlameNode, nextOpts?: Partial<MountFlameOptions>): void {
      if (dead) return;
      rootNode = nextRoot;
      if (nextOpts) {
        const prevSw = opts.sandwichTarget;
        opts = { ...opts, ...nextOpts };
        if (nextOpts.focusId !== undefined) focusId = nextOpts.focusId;
        query = nextOpts.query ?? query;
        view = nextOpts.view ?? (isGraph() ? nextOpts.direction : undefined) ?? view;
        tableSort = nextOpts.tableSort ?? tableSort;
        if (nextOpts.sandwichTarget !== undefined && nextOpts.sandwichTarget !== prevSw) {
          sandwichTarget = nextOpts.sandwichTarget;
          userSandwich = Boolean(nextOpts.sandwichTarget);
        }
      }
      render(true);
    },
    zoomTo: (id) => setZoom(id),
    setQuery: setQueryState,
    setView: setViewState,
    destroy(): void {
      if (dead) return;
      dead = true;
      ac.abort();
      ro?.disconnect();
      tip.remove();
      el.innerHTML = '';
    }
  };
}
