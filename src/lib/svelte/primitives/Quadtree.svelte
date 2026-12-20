<script lang="ts">
  import type { SeriesSpec } from '../../core/types.js';
  import { getChartContext } from '../context.svelte.js';
  import { attachQuadtree } from '../quadtree-attach.js';

  interface Props {
    series?: ReadonlyArray<SeriesSpec>;
    radiusPx?: number;
  }

  let { series, radiusPx = 32 }: Props = $props();
  const ctx = getChartContext();
  const sourceSeries = $derived(series ?? ctx.visibleSeries);

  $effect(() => {
    const el = ctx.plotEl;
    if (!el || ctx.hoverMode !== 'point') {
      ctx.registerQuadtree(true);
      return () => ctx.registerQuadtree(false);
    }
    return attachQuadtree(
      ctx,
      () => sourceSeries,
      () => radiusPx
    )(el);
  });
</script>
