import { escapeAttr, escapeHtml, safeColor } from '../core/escape.js';
import {
  DEFAULT_MAP_RAMP,
  DEFAULT_MAP_VIEWBOX,
  layoutWorldMap,
  normalizeIsoCode,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
  type MapDatum,
  type MapLayout,
  type MapLayoutOptions,
  type MapPaths,
  type MapRegionLayout,
  type MapRegionPath
} from '../core/presets/map.js';

export { DEFAULT_MAP_RAMP, DEFAULT_MAP_VIEWBOX, layoutWorldMap, normalizeIsoCode, WORLD_MAP_HEIGHT, WORLD_MAP_WIDTH };
export type { MapDatum, MapLayout, MapLayoutOptions, MapPaths, MapRegionLayout, MapRegionPath };

export interface MapRenderOptions extends MapLayoutOptions {
  ariaLabel?: string;
  stroke?: string;
  strokeWidth?: number;
  className?: string;
  formatValue?: (value: number) => string;
}

const DEFAULT_STROKE = 'var(--cs-bg, #ffffff)';
const DEFAULT_FMT = (v: number): string => String(v);

export function renderWorldMapSVG(paths: MapPaths, data: ReadonlyArray<MapDatum>, opts: MapRenderOptions = {}): string {
  const layout = layoutWorldMap(paths, data, opts);
  const stroke = safeColor(opts.stroke, DEFAULT_STROKE);
  const sw =
    opts.strokeWidth !== undefined && Number.isFinite(opts.strokeWidth) && opts.strokeWidth >= 0
      ? opts.strokeWidth
      : 0.6;
  const aria = escapeAttr(opts.ariaLabel ?? 'World choropleth map');
  const cls = opts.className ? `cs-map ${escapeAttr(opts.className)}` : 'cs-map';
  const fmt = opts.formatValue ?? DEFAULT_FMT;

  const body = layout.regions
    .map((r) => {
      const display = r.label ? `${r.name} (${r.label})` : r.name;
      const tip = r.value > 0 ? `${display}: ${fmt(r.value)}` : `${display}: 0`;
      const active = r.value > 0 ? ' data-active="true"' : '';
      return (
        `<path data-code="${escapeAttr(r.code)}"${active} d="${escapeAttr(r.d)}" ` +
        `fill="${escapeAttr(r.color)}" stroke="${escapeAttr(stroke)}" stroke-width="${sw}">` +
        `<title>${escapeHtml(tip)}</title></path>`
      );
    })
    .join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="${escapeAttr(layout.viewBox)}" ` +
    `role="img" aria-label="${aria}" style="display:block;width:100%;height:auto">${body}</svg>`
  );
}
