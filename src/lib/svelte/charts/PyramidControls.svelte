<script lang="ts">
  import { resolveStepKeyIndex } from '../../core/presets/pyramid.js';

  interface Props {
    years: ReadonlyArray<number>;
    currentYear: number;
    activeIndex: number;
    formatStep: (step: number) => string;
    formatCohort: (birth: number) => string;
    legendItems: ReadonlyArray<readonly [string, string]>;
    showPlay: boolean;
    showSlider: boolean;
    playing: boolean;
    pinnedBirth: number | null;
    onStepTo: (idx: number) => void;
    onTogglePlay: () => void;
    onClearPin: () => void;
  }

  let p: Props = $props();
  let drag: { x: number; idx: number } | null = $state(null);

  function startDrag(e: PointerEvent): void {
    if (p.years.length <= 1) return;
    drag = { x: e.clientX, idx: p.activeIndex };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  const moveDrag = (e: PointerEvent) => drag && p.onStepTo(drag.idx + Math.round((e.clientX - drag.x) / 18));

  function handleYearKeydown(e: KeyboardEvent): void {
    const target = resolveStepKeyIndex(e.key, p.activeIndex, p.years.length);
    if (target === null) return;
    e.preventDefault();
    e.stopPropagation();
    p.onStepTo(target);
  }

  const handleSlider = (e: Event) => {
    const idx = Number((e.currentTarget as HTMLInputElement).value);
    if (Number.isFinite(idx)) p.onStepTo(idx);
  };
</script>

<div class="cs-pyr-header">
  <div class="cs-pyr-top">
    <div class="cs-pyr-row">
      <button
        type="button"
        class="cs-pyr-arrow"
        data-action="prev-year"
        aria-label="Previous step"
        disabled={p.activeIndex <= 0}
        onclick={() => p.onStepTo(p.activeIndex - 1)}
      >
        ←
      </button>
      <span
        class={['cs-pyr-year', drag && 'is-dragging']}
        role="slider"
        tabindex="0"
        aria-label="Selected step (drag horizontally or use arrow keys)"
        aria-valuemin={p.years[0]}
        aria-valuemax={p.years[p.years.length - 1]}
        aria-valuenow={p.currentYear}
        aria-valuetext={p.formatStep(p.currentYear)}
        data-year={p.currentYear}
        onpointerdown={startDrag}
        onpointermove={moveDrag}
        onpointerup={() => (drag = null)}
        onpointercancel={() => (drag = null)}
        onkeydown={handleYearKeydown}
      >
        {p.formatStep(p.currentYear)}
      </span>
      <button
        type="button"
        class="cs-pyr-arrow"
        data-action="next-year"
        aria-label="Next step"
        disabled={p.activeIndex >= p.years.length - 1}
        onclick={() => p.onStepTo(p.activeIndex + 1)}
      >
        →
      </button>
      {#if p.showPlay}
        <button
          type="button"
          class={['cs-pyr-play', p.playing && 'is-playing']}
          data-action="toggle-play"
          aria-pressed={p.playing}
          aria-label={p.playing ? 'Pause playback' : 'Play animation'}
          disabled={p.years.length <= 1}
          onclick={p.onTogglePlay}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d={p.playing ? 'M3.5 3h3.2v10H3.5ZM9.3 3h3.2v10H9.3Z' : 'M4.2 2.8L13 8L4.2 13.2Z'}
              fill="currentColor"
            />
          </svg>
          {p.playing ? 'Pause' : 'Play'}
        </button>
      {/if}
    </div>
    <div class="cs-pyr-row">
      {#if p.pinnedBirth !== null}
        <button
          type="button"
          class="cs-pyr-pin"
          data-action="clear-pin"
          aria-label="Clear tracked cohort {p.formatCohort(p.pinnedBirth)}"
          onclick={p.onClearPin}
        >
          Tracking {p.formatCohort(p.pinnedBirth)} <span aria-hidden="true">×</span>
        </button>
      {/if}
      <div class="cs-pyr-row cs-pyr-legend">
        {#each p.legendItems as [bg, label] (label)}
          <span class="cs-pyr-row cs-pyr-legend-item">
            <span class="cs-pyr-swatch" style="background: {bg};"></span>{label}
          </span>
        {/each}
      </div>
    </div>
  </div>
  {#if p.showSlider && p.years.length > 1}
    <div class="cs-pyr-row cs-pyr-slider-row">
      <span>{p.formatStep(p.years[0])}</span>
      <input
        type="range"
        class="cs-pyr-slider"
        min={0}
        max={p.years.length - 1}
        step={1}
        value={p.activeIndex}
        aria-label="Timeline step"
        aria-valuetext={p.formatStep(p.currentYear)}
        oninput={handleSlider}
      >
      <span>{p.formatStep(p.years[p.years.length - 1])}</span>
    </div>
  {/if}
</div>

<style>
  .cs-pyr-header {
    display: grid;
    gap: 8px;
    margin-bottom: 10px;
  }
  .cs-pyr-top,
  .cs-pyr-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .cs-pyr-top {
    justify-content: space-between;
  }
  .cs-pyr-legend,
  .cs-pyr-slider-row {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-pyr-header button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--cs-text, #0f172a);
    font: inherit;
    cursor: pointer;
  }
  .cs-pyr-arrow {
    width: 30px;
    height: 30px;
    font: 300 22px / 1 inherit;
  }
  .cs-pyr-play,
  .cs-pyr-pin {
    height: 26px;
    padding: 0 9px;
    border: 1px solid var(--cs-grid, #cbd5e1);
    background: var(--cs-bg, #fff);
  }
  .cs-pyr-play {
    min-width: 66px;
  }
  .cs-pyr-pin {
    border-color: var(--cs-text, #0f172a);
    background: var(--cs-surface, #f8fafc);
    font: 600 11px / 1 inherit;
  }
  .cs-pyr-play.is-playing,
  .cs-pyr-play:hover:not(:disabled),
  .cs-pyr-pin:hover {
    border-color: var(--cs-series-1, #13acf0);
    color: var(--cs-series-1, #13acf0);
  }
  .cs-pyr-header button:disabled {
    opacity: 0.28;
    cursor: not-allowed;
  }
  .cs-pyr-year {
    font: 300 clamp(28px, 4.5vw, 44px) / 0.95 inherit;
    letter-spacing: -0.03em;
    cursor: ew-resize;
    touch-action: none;
  }
  .cs-pyr-year.is-dragging,
  .cs-pyr-arrow:hover:not(:disabled) {
    opacity: 0.7;
  }
  .cs-pyr-header :focus-visible {
    outline: 2px solid var(--cs-series-1, #13acf0);
    outline-offset: 2px;
  }
  .cs-pyr-legend-item {
    gap: 6px;
  }
  .cs-pyr-swatch {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .cs-pyr-slider-row {
    flex-wrap: nowrap;
    padding-right: 48px;
    font-size: 11px;
  }
  .cs-pyr-slider {
    flex: 1;
    margin: 0;
    accent-color: var(--cs-series-1, #13acf0);
    cursor: pointer;
  }
</style>
