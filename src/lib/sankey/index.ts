import { escapeAttr, escapeHtml } from '../core/escape.js';
import {
  layoutSankey,
  SankeyCycleError,
  type SankeyLayout,
  type SankeyLayoutOptions,
  type SankeyLink,
  type SankeyNode
} from '../core/sankey.js';
import type { SankeyData, SankeyLinkInput, SankeyNodeInput } from '../core/types.js';

export { layoutSankey, SankeyCycleError };
export type { SankeyData, SankeyLayout, SankeyLayoutOptions, SankeyLink, SankeyLinkInput, SankeyNode, SankeyNodeInput };

export interface SankeyRenderOptions extends SankeyLayoutOptions {
  ariaLabel?: string;
  showLabels?: boolean;
  labelFontSize?: number;
  className?: string;
}

export function renderSankeySVG(
  data: SankeyData,
  width: number,
  height: number,
  opts: SankeyRenderOptions = {}
): string {
  const { ariaLabel = 'Sankey flow diagram', showLabels = true, labelFontSize = 12, className } = opts;
  const layout = layoutSankey(data, width, height, opts);
  const w = layout.width;
  const h = layout.height;
  const cls = className ? `cs-sankey-svg ${escapeAttr(className)}` : 'cs-sankey-svg';

  let linkSvg = '';
  for (const l of layout.links) {
    const title = `${escapeHtml(l.sourceNode.label)} \u2192 ${escapeHtml(l.targetNode.label)}: ${l.value}`;
    linkSvg +=
      `<path class="cs-sankey-link" d="${l.path}" fill="none" stroke="${l.color}" ` +
      `stroke-opacity="0.38" stroke-width="${l.width}" ` +
      `data-source="${escapeAttr(l.source)}" data-target="${escapeAttr(l.target)}" data-value="${l.value}">` +
      `<title>${title}</title></path>`;
  }

  let nodeSvg = '';
  let labelSvg = '';
  for (const n of layout.nodes) {
    const nw = n.x1 - n.x0;
    const title = `${escapeHtml(n.label)}: ${n.value}`;
    nodeSvg +=
      `<rect class="cs-sankey-node" x="${n.x0}" y="${n.y0}" width="${nw}" height="${n.height}" ` +
      `fill="${n.color}" data-node="${escapeAttr(n.id)}"><title>${title}</title></rect>`;
    if (showLabels) {
      const leftSide = n.x0 < w / 2;
      const tx = leftSide ? n.x1 + 6 : n.x0 - 6;
      const ty = n.y0 + n.height / 2;
      const anchor = leftSide ? 'start' : 'end';
      labelSvg +=
        `<text class="cs-sankey-label" x="${tx}" y="${ty}" font-size="${labelFontSize}" ` +
        `text-anchor="${anchor}" dominant-baseline="middle">${escapeHtml(n.label)}</text>`;
    }
  }

  return (
    `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ` +
    `width="${w}" height="${h}" role="img" aria-label="${escapeAttr(ariaLabel)}">` +
    `<g class="cs-sankey-links">${linkSvg}</g>` +
    `<g class="cs-sankey-nodes">${nodeSvg}</g>` +
    (labelSvg ? `<g class="cs-sankey-labels">${labelSvg}</g>` : '') +
    `</svg>`
  );
}
