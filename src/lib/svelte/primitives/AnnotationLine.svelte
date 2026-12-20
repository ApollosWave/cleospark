<script lang="ts">
  import { assignAnnotationLanes } from '../../core/annotations.js';
  import { safeColor } from '../../core/escape.js';
  import { toEpochMs } from '../../core/scales.js';
  import type { AnnotationSpec, BandAnnotation, HorizontalAnnotation, XDatum } from '../../core/types.js';
  import { getChartContext } from '../context.svelte.js';
  import ThresholdLine from './ThresholdLine.svelte';
  import ZoneBand from './ZoneBand.svelte';

  interface Props {
    x?: XDatum;
    label?: string;
    color?: string;
    style?: 'dashed' | 'solid';
    lane?: number;
    annotations?: ReadonlyArray<AnnotationSpec>;
    minGapPx?: number;
    class?: string;
  }

  let { x, label, color, style = 'dashed', lane, annotations, minGapPx, class: className = '' }: Props = $props();
  const ctx = getChartContext();

  const xPos = (v: XDatum): number =>
    ctx.xScale(ctx.xScaleType === 'band' && typeof v === 'string' ? ctx.data.x.indexOf(v) : toEpochMs(v));

  const view = $derived.by(() => {
    const list: ReadonlyArray<AnnotationSpec> =
      annotations ?? (x !== undefined ? [{ kind: 'vertical', x, label, color, style }] : []);
    const bands: BandAnnotation[] = [];
    const horizontals: HorizontalAnnotation[] = [];
    const sloped: Array<{
      i: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      solid: boolean;
      label?: string;
    }> = [];
    list.forEach((a, i) => {
      if (a.kind === 'band') bands.push(a);
      else if (a.kind === 'horizontal') horizontals.push(a);
      else if (a.kind === 'sloped') {
        const yS = ctx.getYScale(a.yAxisId);
        const [x1, y1, x2, y2] = [xPos(a.x1), yS(a.y1), xPos(a.x2), yS(a.y2)];
        if (Number.isFinite(x1 + y1 + x2 + y2)) {
          sloped.push({
            i,
            x1,
            y1,
            x2,
            y2,
            stroke: safeColor(a.color, '#64748b'),
            solid: a.style === 'solid',
            label: a.label
          });
        }
      }
    });
    const placements = assignAnnotationLanes(list, (v) => (xPos(v) / 100) * ctx.plotWidth, ctx.plotWidth, minGapPx)
      .filter((it) => it.xPct >= 0 && it.xPct <= 100)
      .map((it) => ({
        ...it,
        lane: !annotations && lane !== undefined ? lane : it.lane,
        stroke: safeColor(it.color, 'var(--cs-axis, #94a3b8)')
      }));
    return { bands, horizontals, sloped, placements };
  });
</script>

{#each view.bands as item, i (i)}
  <ZoneBand {...item} axis="y" class={className} />
{/each}

{#each view.horizontals as item, i (i)}
  <ThresholdLine {...item} axis="y" class={className} />
{/each}

{#if view.sloped.length > 0}
  <svg class="cs-annotation-sloped {className}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {#each view.sloped as item (item.i)}
      <line
        x1={item.x1}
        y1={item.y1}
        x2={item.x2}
        y2={item.y2}
        stroke={item.stroke}
        stroke-width="1.25"
        stroke-dasharray={item.solid ? undefined : '4 4'}
        vector-effect="non-scaling-stroke"
      />
    {/each}
  </svg>
  {#each view.sloped as item (item.i)}
    {#if item.label}
      <span
        class="cs-annotation-label"
        style="left:{(item.x1 + item.x2) / 2}%;top:{(item.y1 + item.y2) / 2}%;color:{item.stroke}"
        aria-hidden="true"
      >
        {item.label}
      </span>
    {/if}
  {/each}
{/if}

{#each view.placements as item (item.index)}
  <div
    class="cs-annotation-v {className}"
    style="left:{item.xPct}%;border-left-style:{item.style};border-left-color:{item.stroke}"
    aria-hidden="true"
  >
    {#if item.label}
      <span class="cs-annotation-label" style="top:{item.lane * 15}px;color:{item.stroke}">{item.label}</span>
    {/if}
  </div>
{/each}

<style>
  .cs-annotation-v {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px dashed var(--cs-axis, #94a3b8);
    pointer-events: none;
  }
  .cs-annotation-sloped {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .cs-annotation-label {
    position: absolute;
    left: 4px;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
  }
</style>
