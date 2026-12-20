import { escapeAttr, escapeHtml } from '../core/escape.js';
import { fmtCoord } from '../core/num.js';
import {
  layoutLineage,
  LINEAGE_STATUS_COLORS,
  traceLineageAncestry,
  type LineageAncestry,
  type LineageData,
  type LineageEdgeInput,
  type LineageLayout,
  type LineageLayoutEdge,
  type LineageLayoutNode,
  type LineageLayoutOptions,
  type LineageLayoutStage,
  type LineageNodeInput,
  type LineageStageInput,
  type LineageStatus
} from '../core/lineage.js';

export { layoutLineage, LINEAGE_STATUS_COLORS, traceLineageAncestry };
export type {
  LineageAncestry,
  LineageData,
  LineageEdgeInput,
  LineageLayout,
  LineageLayoutEdge,
  LineageLayoutNode,
  LineageLayoutOptions,
  LineageLayoutStage,
  LineageNodeInput,
  LineageStageInput,
  LineageStatus
};

export interface LineageRenderOptions extends LineageLayoutOptions {
  ariaLabel?: string;
  className?: string;
}

function hashTag(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function clipText(text: string, maxChars: number): string {
  if (maxChars < 2 || text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}\u2026`;
}

export function renderLineageSVG(data: LineageData, opts: LineageRenderOptions = {}): string {
  const { ariaLabel = 'Staged lineage diagram', className } = opts;
  const layout = layoutLineage(data, opts);
  const w = layout.width;
  const h = layout.height;
  const cls = className ? `cs-lineage-svg ${escapeAttr(className)}` : 'cs-lineage-svg';
  const lanePad = layout.lanePad;
  const tag = hashTag(`${w}x${h}:${layout.nodes.map((n) => n.id).join(',')}`);

  let defsSvg = '';
  let laneSvg = '';
  for (const s of layout.stages) {
    const lx = s.x - lanePad;
    const ly = s.y - 4;
    const lw = s.width + lanePad * 2;
    const lh = s.height + 8;
    const ty = s.y + Math.min(18, Math.max(12, layout.headerHeight * 0.6));
    const maxStageChars = Math.max(6, Math.floor((s.width - 24) / 6.5));
    laneSvg +=
      `<g class="cs-lineage-lane" data-stage="${escapeAttr(s.id)}">` +
      `<rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="6" ` +
      `fill="var(--cs-surface, #f8fafc)" stroke="var(--cs-grid, #e2e8f0)" stroke-width="1"/>` +
      `<text class="cs-lineage-stage-label" x="${s.x + 2}" y="${ty}" font-size="11" font-weight="600" ` +
      `fill="var(--cs-text-muted, #64748b)">${escapeHtml(clipText(s.label, maxStageChars))}</text>` +
      `<text class="cs-lineage-stage-count" x="${s.x + s.width - 2}" y="${ty}" font-size="11" ` +
      `text-anchor="end" fill="var(--cs-text-muted, #64748b)">${s.count}</text>` +
      `</g>`;
  }

  let edgeSvg = '';
  for (const e of layout.edges) {
    const sw = e.status === 'winner' ? 2 : 1.4;
    const dash = e.dashed ? ' stroke-dasharray="4 3"' : '';
    const op = e.status === 'winner' ? '0.92' : '0.68';
    const tip = e.label ? `${e.source} \u2192 ${e.target}: ${e.label}` : `${e.source} \u2192 ${e.target}`;
    edgeSvg +=
      `<path class="cs-lineage-edge" d="${e.path}" fill="none" stroke="${e.color}" ` +
      `stroke-width="${sw}" stroke-opacity="${op}"${dash} ` +
      `data-source="${escapeAttr(e.source)}" data-target="${escapeAttr(e.target)}" data-status="${e.status}">` +
      `<title>${escapeHtml(tip)}</title></path>`;
  }

  let nodeSvg = '';
  layout.nodes.forEach((n, idx) => {
    const accent = n.color;
    const clipId = `cs-lg-${tag}-${idx}`;
    const innerW = Math.max(0, n.width - 16);
    defsSvg +=
      `<clipPath id="${clipId}">` +
      `<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="6"/>` +
      `</clipPath>`;

    const borderStroke = n.status === 'failed' ? accent : 'var(--cs-grid, #e2e8f0)';
    const borderDash = n.status === 'failed' ? ' stroke-dasharray="3 2"' : '';
    const titleY = fmtCoord(n.subtitle ? n.y + n.height * 0.41 : n.y + n.height * 0.56);
    const subY = fmtCoord(n.y + n.height * 0.74);
    const badgeW = n.badge ? Math.min(innerW * 0.4, n.badge.length * 6.2 + 6) : 0;
    const titleMax = Math.max(4, Math.floor((innerW - badgeW) / 7));
    const subMax = Math.max(4, Math.floor(innerW / 6.3));
    const tipText = n.subtitle ? `${n.title} · ${n.subtitle}` : n.title;

    let textSvg =
      `<text class="cs-lineage-title" x="${n.x + 10}" y="${titleY}" font-size="12" font-weight="600" ` +
      `fill="var(--cs-text, #0f172a)">${escapeHtml(clipText(n.title, titleMax))}</text>`;
    if (n.badge) {
      textSvg +=
        `<text class="cs-lineage-badge" x="${n.x + n.width - 8}" y="${titleY}" font-size="10" font-weight="600" ` +
        `text-anchor="end" fill="${accent}">${escapeHtml(clipText(n.badge, 16))}</text>`;
    }
    if (n.subtitle) {
      textSvg +=
        `<text class="cs-lineage-subtitle" x="${n.x + 10}" y="${subY}" font-size="10.5" ` +
        `fill="var(--cs-text-muted, #64748b)">${escapeHtml(clipText(n.subtitle, subMax))}</text>`;
    }

    nodeSvg +=
      `<g class="cs-lineage-node" data-node="${escapeAttr(n.id)}" data-stage="${escapeAttr(n.stage)}" ` +
      `data-status="${n.status}"><title>${escapeHtml(tipText)}</title>` +
      `<g clip-path="url(#${clipId})">` +
      `<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="6" fill="var(--cs-bg, #ffffff)"/>` +
      `<rect x="${n.x}" y="${n.y}" width="3" height="${n.height}" fill="${accent}"/>` +
      `${textSvg}</g>` +
      `<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="6" fill="none" ` +
      `stroke="${borderStroke}" stroke-width="1"${borderDash}/>` +
      `</g>`;
  });

  return (
    `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ` +
    `width="${w}" height="${h}" role="img" aria-label="${escapeAttr(ariaLabel)}">` +
    (defsSvg ? `<defs>${defsSvg}</defs>` : '') +
    `<g class="cs-lineage-lanes">${laneSvg}</g>` +
    `<g class="cs-lineage-edges">${edgeSvg}</g>` +
    `<g class="cs-lineage-nodes">${nodeSvg}</g>` +
    `</svg>`
  );
}
