import { escapeHtml } from '../core/escape.js';
import {
  formatPct,
  normalizeDistribution,
  positiveFinite,
  scaleSegments,
  statusColor,
  type DistributionOptions,
  type DistributionStatsItem,
  type NormalizedSegment,
  type StatusBlock
} from '../core/presets/distribution.js';
import type { DistributionSegment } from '../core/types.js';

export type { DistributionOptions, DistributionSegment, DistributionStatsItem, StatusBlock };

export interface DistributionBarRenderOptions extends DistributionOptions {
  height?: number;
  markerLabel?: string;
  stats?: ReadonlyArray<DistributionStatsItem>;
  showCounts?: boolean;
  ariaLabel?: string;
  className?: string;
}

export interface StatusStripRenderOptions {
  height?: number;
  gap?: number;
  ariaLabel?: string;
  className?: string;
}

function renderSegs(segments: ReadonlyArray<NormalizedSegment>): string {
  let out = '';
  for (const s of segments) {
    if (s.pct > 0) {
      const p = formatPct(s.pct);
      out +=
        `<span class="cs-dist-seg" style="width:${p}%;background:${s.color}" ` +
        `title="${escapeHtml(s.label)}: ${p}%"></span>`;
    }
  }
  return out;
}

export function renderDistributionStrip(
  segments: ReadonlyArray<DistributionSegment>,
  { height, ariaLabel, className }: { height?: number; ariaLabel?: string; className?: string } = {}
): string {
  return (
    `<div class="cs-root cs-dist-strip${className ? ` ${escapeHtml(className)}` : ''}" role="img"` +
    `${ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : ''} ` +
    `style="display:flex;width:100%;height:${positiveFinite(height) || 6}px;overflow:hidden;` +
    `border-radius:999px;background:var(--cs-grid,#e2e8f0)">` +
    `${renderSegs(scaleSegments(segments).segments)}</div>`
  );
}

export function renderDistributionBar(
  segments: ReadonlyArray<DistributionSegment>,
  opts: DistributionBarRenderOptions = {}
): string {
  const h = positiveFinite(opts.height) || 10;
  const cls = opts.className ? ` ${escapeHtml(opts.className)}` : '';
  const aria = opts.ariaLabel ? ` aria-label="${escapeHtml(opts.ariaLabel)}"` : '';
  const layout = normalizeDistribution(segments, opts);
  const segHtml = renderSegs(layout.segments);
  const pinHtml =
    layout.markerPct !== null
      ? `<span class="cs-dist-pin" style="left:${formatPct(layout.markerPct)}%"` +
        ` title="${escapeHtml(opts.markerLabel ?? '')}"></span>`
      : '';
  const statsHtml = opts.stats?.length
    ? `<div class="cs-dist-stats">${opts.stats
        .map((st) => `<span>${escapeHtml(st.label)}: <strong>${escapeHtml(String(st.value))}</strong></span>`)
        .join('')}</div>`
    : '';
  const countsHtml = opts.showCounts
    ? `<div class="cs-dist-counts">${layout.segments
        .map((s) => `<span>${escapeHtml(s.label)}: ${s.value} (${formatPct(s.pct)}%)</span>`)
        .join('')}</div>`
    : '';
  const bg = 'var(--cs-grid,#e2e8f0)';
  const trackStyle = `position:relative;display:flex;width:100%;height:${h}px;border-radius:4px;background:${bg}`;
  return (
    `<div class="cs-root cs-dist-bar${cls}" role="img"${aria}>` +
    `<div class="cs-dist-track" style="${trackStyle}">${segHtml}${pinHtml}</div>${statsHtml}${countsHtml}</div>`
  );
}

export function renderStatusStrip(blocks: ReadonlyArray<StatusBlock>, opts: StatusStripRenderOptions = {}): string {
  const h = positiveFinite(opts.height) || 18;
  const gap = opts.gap !== undefined && Number.isFinite(opts.gap) && opts.gap >= 0 ? opts.gap : 2;
  const cls = opts.className ? ` ${escapeHtml(opts.className)}` : '';
  const aria = opts.ariaLabel ? ` aria-label="${escapeHtml(opts.ariaLabel)}"` : '';
  const inner = blocks
    .map((b) => {
      const title = escapeHtml(b.title ?? b.label ?? b.status);
      return (
        `<span class="cs-status-block" data-status="${escapeHtml(b.status)}" ` +
        `style="flex:1;background:${statusColor(b)}" title="${title}"></span>`
      );
    })
    .join('');
  const style = `display:flex;gap:${gap}px;height:${h}px`;
  return `<div class="cs-root cs-status-strip${cls}" role="img"${aria} style="${style}">${inner}</div>`;
}
