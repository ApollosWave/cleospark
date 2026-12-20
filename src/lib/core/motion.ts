export function interpolateNumbers(from: ReadonlyArray<number>, to: ReadonlyArray<number>, t: number): number[] {
  const out = new Array<number>(to.length);
  for (let i = 0; i < to.length; i++) {
    out[i] = i < from.length ? from[i] + (to[i] - from[i]) * t : to[i];
  }
  return out;
}

export function easeOutCubic(t: number): number {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  const inv = 1 - u;
  return 1 - inv * inv * inv;
}

export function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
