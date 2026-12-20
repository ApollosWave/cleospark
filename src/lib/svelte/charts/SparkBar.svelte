<script lang="ts">
  import type { ComponentProps } from 'svelte';

  import Sparkline from './Sparkline.svelte';

  type Props = Omit<ComponentProps<typeof Sparkline>, 'kind'>;
  let props: Props = $props();
</script>

<Sparkline {...props} kind="bar" ariaLabel={props.ariaLabel ?? 'Spark bar chart'} />
