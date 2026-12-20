import type { PointerPos } from './tooltip-portal.js';

export interface HoverAnchor<K = number> {
  readonly active: K | null;
  readonly anchorEl: Element | null;
  readonly pointer: PointerPos | null;
  enter(key: K, el: Element, e?: PointerEvent): void;
  move(e: PointerEvent): void;
  leave(key?: K): void;
  clear(): void;
}

export function createHoverAnchor<K = number>(): HoverAnchor<K> {
  let active = $state<K | null>(null);
  let anchorEl = $state<Element | null>(null);
  let pointer = $state<PointerPos | null>(null);

  return {
    get active() {
      return active;
    },
    get anchorEl() {
      return anchorEl;
    },
    get pointer() {
      return pointer;
    },
    enter(key: K, el: Element, e?: PointerEvent) {
      active = key;
      anchorEl = el;
      pointer = e ? { x: e.clientX, y: e.clientY } : null;
    },
    move(e: PointerEvent) {
      pointer = { x: e.clientX, y: e.clientY };
    },
    leave(key?: K) {
      if (key === undefined || active === key) {
        active = null;
        anchorEl = null;
        pointer = null;
      }
    },
    clear() {
      active = null;
      anchorEl = null;
      pointer = null;
    }
  };
}
