import { safeColor } from '../escape.js';

export interface MapRegionPath {
  n: string;
  d: string;
}

export type MapPaths = Readonly<Record<string, MapRegionPath>>;

export interface MapDatum {
  code: string;
  value: number;
  label?: string;
}

export interface MapLayoutOptions {
  width?: number;
  height?: number;
  ramp?: ReadonlyArray<string>;
  emptyColor?: string;
  max?: number;
}

export interface MapRegionLayout {
  code: string;
  name: string;
  d: string;
  value: number;
  ratio: number;
  color: string;
  label?: string;
}

export interface MapLayout {
  viewBox: string;
  width: number;
  height: number;
  maxValue: number;
  activeCount: number;
  regions: MapRegionLayout[];
}

export const WORLD_MAP_WIDTH = 720;
export const WORLD_MAP_HEIGHT = 360;
export const DEFAULT_MAP_VIEWBOX = `0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`;
export const DEFAULT_MAP_RAMP: ReadonlyArray<string> = Object.freeze([
  '#d7e6f0',
  '#9bc1db',
  '#5c95bc',
  '#2a6f97',
  '#184a68'
]);
const DEFAULT_EMPTY_COLOR = 'var(--cs-surface-2, #e5e9ee)';

export function normalizeIsoCode(raw: string): string {
  const trimmed = raw.trim();
  return /^\d{1,3}$/.test(trimmed) ? trimmed.padStart(3, '0') : trimmed;
}

function pickRampColor(ratio: number, ramp: ReadonlyArray<string>): string {
  return ramp[Math.min(ramp.length - 1, Math.floor(ratio * ramp.length))];
}

export function layoutWorldMap(paths: MapPaths, data: ReadonlyArray<MapDatum>, opts: MapLayoutOptions = {}): MapLayout {
  const width = Math.max(1, opts.width !== undefined && Number.isFinite(opts.width) ? opts.width : WORLD_MAP_WIDTH);
  const height = Math.max(
    1,
    opts.height !== undefined && Number.isFinite(opts.height) ? opts.height : WORLD_MAP_HEIGHT
  );
  const ramp =
    opts.ramp && opts.ramp.length > 0 ? opts.ramp.map((c) => safeColor(c, DEFAULT_MAP_RAMP[2])) : DEFAULT_MAP_RAMP;
  const emptyColor = safeColor(opts.emptyColor, DEFAULT_EMPTY_COLOR);

  const totals = new Map<string, { value: number; label?: string }>();
  for (const row of data) {
    if (!Number.isFinite(row.value) || row.value <= 0) continue;
    const code = normalizeIsoCode(row.code);
    const prev = totals.get(code);
    if (prev) {
      prev.value += row.value;
      if (row.label) prev.label = row.label;
    } else {
      totals.set(code, { value: row.value, label: row.label });
    }
  }

  let maxValue = opts.max !== undefined && Number.isFinite(opts.max) && opts.max > 0 ? opts.max : 0;
  if (maxValue === 0) {
    for (const entry of totals.values()) {
      if (entry.value > maxValue) maxValue = entry.value;
    }
  }

  const regions: MapRegionLayout[] = [];
  let activeCount = 0;
  for (const code of Object.keys(paths).sort()) {
    const geo = paths[code];
    if (!geo || !geo.d) continue;
    const entry = totals.get(code);
    const value = entry ? entry.value : 0;
    const ratio = value > 0 && maxValue > 0 ? Math.min(1, value / maxValue) : 0;
    const color = value > 0 ? pickRampColor(ratio, ramp) : emptyColor;
    if (value > 0) activeCount += 1;
    regions.push({
      code,
      name: geo.n,
      d: geo.d,
      value,
      ratio,
      color,
      label: entry?.label
    });
  }

  return {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    maxValue,
    activeCount,
    regions
  };
}
