import { escapeAttr, escapeHtml, safeColor } from '../core/escape.js';
import {
  layoutTreemap,
  resolveBranchColors,
  TREEMAP_PALETTE,
  type TreemapLayout,
  type TreemapNodeInput,
  type TreemapRect
} from '../core/treemap.js';

export { layoutTreemap, resolveBranchColors, TREEMAP_PALETTE };
export type { TreemapLayout, TreemapNodeInput, TreemapRect };

export interface TreemapRenderOptions {
  ariaLabel?: string;
  palette?: ReadonlyArray<string>;
  showLabels?: boolean;
  labelFontSize?: number;
  minLabelWidth?: number;
  minLabelHeight?: number;
  stroke?: string;
  strokeWidth?: number;
  className?: string;
}

function finiteNonNeg(value: number | undefined, fallback: number, min = 0): number {
  return value !== undefined && Number.isFinite(value) && value >= min ? value : fallback;
}

export function renderTreemapSVG(
  root: TreemapNodeInput,
  width = 640,
  height = 400,
  opts: TreemapRenderOptions = {}
): string {
  const { ariaLabel = 'Treemap', palette = TREEMAP_PALETTE, showLabels = true, stroke = '#ffffff', className } = opts;
  const labelFontSize = finiteNonNeg(opts.labelFontSize, 12, 1);
  const minLabelWidth = finiteNonNeg(opts.minLabelWidth, 44);
  const minLabelHeight = finiteNonNeg(opts.minLabelHeight, 22);
  const strokeWidth = finiteNonNeg(opts.strokeWidth, 1.5);

  const layout = layoutTreemap(root, width, height, palette);
  const w = layout.width;
  const h = layout.height;
  const cls = className ? `cs-treemap-svg ${escapeAttr(className)}` : 'cs-treemap-svg';
  const safeStroke = safeColor(stroke, '#ffffff');

  let cellSvg = '';
  let labelSvg = '';

  for (const node of layout.nodes) {
    if (node.hasChildren) continue;
    const rw = node.x1 - node.x0;
    const rh = node.y1 - node.y0;
    const title = `${escapeHtml(node.label)}: ${node.value}`;

    cellSvg +=
      `<rect class="cs-treemap-cell" x="${node.x0}" y="${node.y0}" width="${rw}" height="${rh}" ` +
      `fill="${node.color}" stroke="${safeStroke}" stroke-width="${strokeWidth}" ` +
      `data-id="${escapeAttr(node.id)}" data-value="${node.value}"><title>${title}</title></rect>`;

    if (showLabels && rw >= minLabelWidth && rh >= minLabelHeight) {
      const tx = node.x0 + 6;
      const ty = node.y0 + labelFontSize + 5;
      labelSvg +=
        `<text class="cs-treemap-label" x="${tx}" y="${ty}" font-size="${labelFontSize}" ` +
        `fill="#ffffff">${escapeHtml(node.label)}</text>`;
    }
  }

  return (
    `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ` +
    `width="${w}" height="${h}" role="img" aria-label="${escapeAttr(ariaLabel)}">` +
    `<g class="cs-treemap-cells">${cellSvg}</g>` +
    (labelSvg ? `<g class="cs-treemap-labels">${labelSvg}</g>` : '') +
    `</svg>`
  );
}
