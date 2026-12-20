<script module lang="ts">
  export interface BulletThreshold {
    value: number;
    color: string;
    label?: string;
  }
</script>

<script lang="ts">
  interface Props {
    value: number | null | undefined;
    max: number;
    min?: number;
    thresholds?: ReadonlyArray<BulletThreshold>;
    color?: string;
    formatValue?: (value: number) => string;
    showValue?: boolean;
    valueWidth?: string;
    emptyLabel?: string;
    ariaLabel?: string;
    class?: string;
  }

  let {
    value,
    max,
    min = 0,
    thresholds,
    color = 'var(--cs-series-1, #13acf0)',
    formatValue = (v: number) => String(v),
    showValue = true,
    valueWidth = '3.4em',
    emptyLabel = '—',
    ariaLabel,
    class: className = ''
  }: Props = $props();

  const hasValue = $derived(typeof value === 'number' && Number.isFinite(value));
  const span = $derived(Number.isFinite(max - min) && max > min ? max - min : 1);
  const pctOf = (v: number): number => Math.max(0, Math.min(100, ((v - min) / span) * 100));
  const needlePct = $derived(hasValue ? pctOf(value as number) : null);

  const resolvedColor = $derived.by(() => {
    if (!hasValue || !thresholds || thresholds.length === 0) return color;
    const v = value as number;
    for (const band of thresholds) {
      if (v <= band.value) return band.color;
    }
    return thresholds[thresholds.length - 1].color;
  });

  const rails = $derived(
    (thresholds ?? [])
      .filter((t) => Number.isFinite(t.value) && t.value > min && t.value < max)
      .map((t, i) => ({ key: `${i}-${t.value}`, pct: pctOf(t.value), color: t.color }))
  );

  const displayVal = $derived(hasValue ? formatValue(value as number) : emptyLabel);
</script>

<div
  class="cs-root cs-needle {className}"
  role="img"
  aria-label={ariaLabel ?? (hasValue ? displayVal : 'No data')}
  data-empty={hasValue ? undefined : 'true'}
>
  {#if showValue}
    <span class={['cs-needle-val', !hasValue && 'is-empty']} style="min-width: {valueWidth}">{displayVal}</span>
  {/if}
  <span class="cs-needle-track" aria-hidden="true">
    {#each rails as rail (rail.key)}
      <span class="cs-needle-rail" style="left: {rail.pct}%; border-left-color: {rail.color}"></span>
    {/each}
    {#if needlePct !== null}
      <span class="cs-needle-stem" style="width: {needlePct}%; background: {resolvedColor}"></span>
      <span class="cs-needle-dot" style="left: {needlePct}%; background: {resolvedColor}"></span>
    {/if}
  </span>
</div>

<style>
  .cs-needle {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    font-variant-numeric: tabular-nums;
  }

  .cs-needle-val {
    flex: 0 0 auto;
    text-align: right;
    font-size: 12px;
    line-height: 1.2;
    color: var(--cs-text, #0f172a);
    white-space: nowrap;
  }

  .cs-needle-val.is-empty {
    color: var(--cs-text-muted, #64748b);
  }

  .cs-needle-track {
    position: relative;
    flex: 1 1 0;
    min-width: 48px;
    height: 18px;
  }

  .cs-needle-rail {
    position: absolute;
    inset-block: -4px;
    border-left: 1px dashed var(--cs-axis, #94a3b8);
    opacity: 0.34;
    pointer-events: none;
  }

  .cs-needle-stem {
    position: absolute;
    left: 0;
    top: 50%;
    height: 1.5px;
    transform: translateY(-50%);
    border-radius: 1px;
    transition: width var(--cs-motion-duration, 240ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }

  .cs-needle-dot {
    position: absolute;
    top: 50%;
    width: 5px;
    height: 5px;
    border-radius: 1px;
    transform: translate(-50%, -50%);
    transition: left var(--cs-motion-duration, 240ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }

  @media (prefers-reduced-motion: reduce) {
    .cs-needle-stem,
    .cs-needle-dot {
      transition: none;
    }
  }
</style>
