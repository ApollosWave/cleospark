<script lang="ts">
  import type { Snippet } from 'svelte';

  import { getChartContext } from '../context.svelte.js';

  interface Props {
    class?: string;
    overflow?: 'visible' | 'hidden';
    children?: Snippet;
  }

  let { class: className = '', overflow = 'visible', children }: Props = $props();
  const ctx = getChartContext();
</script>

<svg
  class="cs-svg {className}"
  viewBox="0 0 {ctx.plotWidth} {ctx.plotHeight}"
  preserveAspectRatio="none"
  style="overflow: {overflow}"
  aria-hidden="true"
>
  {@render children?.()}
</svg>

<style>
  .cs-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
