import { escapeAttr, escapeHtml } from '../core/escape.js';
import { fmtCoord } from '../core/num.js';
import { computeRadarLayout } from '../core/radar.js';
import type {
  RadarAxis,
  RadarLayout,
  RadarLayoutOptions,
  RadarPolygon,
  RadarRing,
  RadarSeries,
  RadarSpoke,
  RadarVertex
} from '../core/radar.js';

export { computeRadarLayout };
export type {
  RadarAxis,
  RadarLayout,
  RadarLayoutOptions,
  RadarPolygon,
  RadarRing,
  RadarSeries,
  RadarSpoke,
  RadarVertex
};

export interface RenderRadarSvgOptions extends RadarLayoutOptions {
  activeId?: string | null;
  showScaleLabels?: boolean;
  ariaLabel?: string;
}

export function renderRadarSVG(
  axes: ReadonlyArray<RadarAxis>,
  series: ReadonlyArray<RadarSeries>,
  opts: RenderRadarSvgOptions = {}
): string {
  const lay = computeRadarLayout(axes, series, opts);
  const dense = lay.polygons.length > 4;
  const activeId = opts.activeId ?? null;
  let inner = '';

  const muted = 'var(--cs-text-muted,#64748b)';
  for (const ring of lay.rings) {
    inner += `<polygon points="${ring.points}" fill="none" stroke="var(--cs-grid,#e2e8f0)" stroke-width="1"/>`;
  }
  for (const sp of lay.spokes) {
    inner +=
      `<line x1="${fmtCoord(lay.cx)}" y1="${fmtCoord(lay.cy)}"` +
      ` x2="${fmtCoord(sp.x2)}" y2="${fmtCoord(sp.y2)}" stroke="var(--cs-grid,#e2e8f0)" stroke-width="1"/>`;
    inner +=
      `<text x="${fmtCoord(sp.labelX)}" y="${fmtCoord(sp.labelY)}" text-anchor="${sp.anchor}"` +
      ` dominant-baseline="${sp.baseline}" font-size="11.5" fill="${muted}">${escapeHtml(sp.label)}</text>`;
  }
  if (opts.showScaleLabels !== false) {
    for (const ring of lay.rings) {
      inner +=
        `<text x="${fmtCoord(ring.labelX)}" y="${fmtCoord(ring.labelY)}"` +
        ` text-anchor="middle" font-size="9.5" fill="${muted}">${ring.value}</text>`;
    }
  }
  const ordered = activeId
    ? [...lay.polygons.filter((p) => p.id !== activeId), ...lay.polygons.filter((p) => p.id === activeId)]
    : lay.polygons;
  for (const poly of ordered) {
    const hi = activeId === poly.id;
    const strokeOp = activeId ? (hi ? 1 : 0.14) : dense ? 0.24 : 0.85;
    const fillOp = activeId ? (hi ? 0.16 : 0.015) : dense ? 0.03 : 0.1;
    inner +=
      `<polygon points="${poly.points}" fill="${escapeAttr(poly.color)}" fill-opacity="${fillOp}"` +
      ` stroke="${escapeAttr(poly.color)}" stroke-opacity="${strokeOp}" stroke-width="${hi ? 2 : 1.3}">` +
      `<title>${escapeHtml(poly.label)}</title></polygon>`;
  }
  const lbl = escapeAttr(opts.ariaLabel ?? 'Radar chart');
  const vb = `0 0 ${lay.size} ${lay.size}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${lbl}">${inner}</svg>`;
}
