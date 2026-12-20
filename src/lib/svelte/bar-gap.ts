import { clamp } from '../core/num.js';

export type BarGapValue = number | string;

function readCssVar(name: string, hostEl?: Element | null, styleHint?: string): string | undefined {
  if (styleHint) {
    const m = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(styleHint);
    if (m?.[1]) return m[1];
  }
  return hostEl && typeof getComputedStyle === 'function' ? getComputedStyle(hostEl).getPropertyValue(name) : undefined;
}

export function parseBarGap(raw: BarGapValue | undefined, spanPx: number): number | undefined {
  if (typeof raw === 'number') return Number.isFinite(raw) ? clamp(raw, 0, 0.9) : undefined;
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim();
  const num = s ? Number.parseFloat(s) : NaN;
  if (!Number.isFinite(num) || num < 0) return undefined;
  if (s.endsWith('px')) return spanPx > 0 ? clamp(num / spanPx, 0, 0.9) : undefined;
  return clamp(s.endsWith('%') ? num / 100 : num, 0, 0.9);
}

export function resolveBarGap(
  propGap: BarGapValue | undefined,
  hostEl: Element | null | undefined,
  styleHint: string | undefined,
  spanPx: number,
  fallback = 0.2
): number {
  return parseBarGap(propGap, spanPx) ?? parseBarGap(readCssVar('--cs-bar-gap', hostEl, styleHint), spanPx) ?? fallback;
}

export function resolveBarRadius(propRadius: number | undefined, hostEl?: Element | null, styleHint?: string): number {
  if (typeof propRadius === 'number' && Number.isFinite(propRadius)) return Math.max(0, propRadius);
  const n = Number.parseFloat((readCssVar('--cs-bar-radius', hostEl, styleHint) ?? '').trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
}
