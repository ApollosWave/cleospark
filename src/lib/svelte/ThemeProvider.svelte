<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    theme?: 'light' | 'dark';
    class?: string;
    children?: Snippet;
  }

  let { theme = 'light', class: className = '', children }: Props = $props();
</script>

<div class="cs-root {className}" data-chart-theme={theme} data-theme={theme}>
  {@render children?.()}
</div>
