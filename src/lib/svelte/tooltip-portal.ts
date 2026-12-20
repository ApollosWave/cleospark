import { syncPortalTheme } from '../core/portal-theme.js';
import { computeTooltipPosition } from '../core/tooltip-pos.js';
import type { Rect } from '../core/types.js';

export interface PointerPos {
  x: number;
  y: number;
}

export function toRect(r: DOMRect): Rect {
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

export function portalTooltip(host: Element | null | undefined, target?: HTMLElement) {
  return (node: HTMLElement) => {
    const dest = target ?? document.body;
    const root = host ?? node.closest('.cs-root');
    if (dest === document.body) syncPortalTheme(node, root);
    dest.appendChild(node);
    return () => {
      node.remove();
    };
  };
}

function applyTooltipPos(
  node: HTMLElement,
  anchor: Rect,
  boundary: Rect,
  pad: number,
  r = node.getBoundingClientRect()
): void {
  const pos = computeTooltipPosition(
    anchor,
    { width: r.width || node.offsetWidth, height: r.height || node.offsetHeight },
    boundary,
    pad
  );
  node.style.left = `${pos.left}px`;
  node.style.top = `${pos.top}px`;
  node.dataset.flippedX = String(pos.flippedX);
  node.dataset.flippedY = String(pos.flippedY);
}

export function placeTooltip(
  pos: PointerPos | null,
  anchorEl: Element | null,
  fallbackEl?: Element | null,
  pad = 8,
  boundary?: Rect | null
) {
  return (node: HTMLElement) => {
    const target = anchorEl ?? fallbackEl;
    const anchor: Rect = pos
      ? { left: pos.x, top: pos.y, width: 0, height: 0 }
      : target
        ? toRect(target.getBoundingClientRect())
        : { left: 0, top: 0, width: 0, height: 0 };
    const bound = boundary ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    applyTooltipPos(node, anchor, bound, pad);
  };
}

export function placeAnchorRect(
  anchorRect: Rect | null,
  boundEl: HTMLElement | null,
  chartEl: Element | null,
  pad = 8
) {
  return (node: HTMLElement) => {
    if (!anchorRect) return;
    const r = node.getBoundingClientRect();
    let bound: Rect;
    if (boundEl) {
      bound = toRect(boundEl.getBoundingClientRect());
    } else {
      let left = 0;
      let width = window.innerWidth;
      if (chartEl) {
        const cr = chartEl.getBoundingClientRect();
        const il = Math.max(0, cr.left);
        const ir = Math.min(width, cr.right);
        if (ir - il >= (r.width || node.offsetWidth) + pad * 2) [left, width] = [il, ir - il];
      }
      bound = { left, top: 0, width, height: window.innerHeight };
    }
    applyTooltipPos(node, anchorRect, bound, pad, r);
  };
}
