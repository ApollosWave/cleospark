<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    class?: string;
    overflow?: 'visible' | 'hidden';
    children?: Snippet;
  }

  let { class: className = '', overflow = 'visible', children }: Props = $props();
</script>

<svg
  class="cs-scaled-svg {className}"
  viewBox="0 0 100 100"
  preserveAspectRatio="none"
  style="overflow: {overflow}"
  aria-hidden="true"
>
  {@render children?.()}
</svg>

<style>
  .cs-scaled-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .cs-scaled-svg :global(*) {
    vector-effect: non-scaling-stroke;
  }
</style>
