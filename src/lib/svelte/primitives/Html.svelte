<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    class?: string;
    children?: Snippet;
  }

  let { class: className = '', children }: Props = $props();
</script>

<div class="cs-html {className}">
  {@render children?.()}
</div>

<style>
  .cs-html {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
</style>
