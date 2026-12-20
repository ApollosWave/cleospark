import { Spring } from 'svelte/motion';

import { shouldReduceMotion } from '../core/motion.js';

export function createReducedMotion(): { readonly reduced: boolean } {
  let reduced = $state(shouldReduceMotion());

  $effect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = mql.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
  });

  return {
    get reduced() {
      return reduced;
    }
  };
}

export function createSpringValue(
  initial: number,
  opts: { stiffness?: number; damping?: number } = {}
): { readonly current: number; set(target: number, instant?: boolean): void } {
  const motion = createReducedMotion();
  const spring = new Spring(initial, {
    stiffness: opts.stiffness ?? 0.14,
    damping: opts.damping ?? 0.72
  });

  return {
    get current() {
      return spring.current;
    },
    set(target: number, instant = false) {
      spring.set(target, { instant: instant || motion.reduced });
    }
  };
}
