<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    empty?: string | Snippet;
    fallback?: string;
    class?: string;
  }

  let { empty, fallback = 'No data available', class: className = 'cs-empty' }: Props = $props();
</script>

{#if typeof empty === 'function'}
  {@render empty()}
{:else}
  <div class={className}>{empty ?? fallback}</div>
{/if}
