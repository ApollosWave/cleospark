<script lang="ts">
  import DonutChart, { type DonutChartProps } from './DonutChart.svelte';

  type Props = Omit<DonutChartProps, 'innerRadius' | 'center'>;

  let { activeIndex = $bindable(null), ariaLabel = 'Pie chart', ...rest }: Props = $props();
</script>

<DonutChart {...rest} innerRadius={0} {ariaLabel} bind:activeIndex />
