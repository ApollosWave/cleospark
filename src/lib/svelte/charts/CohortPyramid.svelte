<script module lang="ts">
  export type {
    PopulationRecord as CohortRecord,
    PopulationRecord,
    PopulationTooltipContext as CohortTooltipContext,
    PopulationTooltipContext,
    PyramidMode
  } from '../../core/presets/pyramid.js';
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Spring } from 'svelte/motion';

  import { safeColor } from '../../core/escape.js';
  import { formatSI } from '../../core/format.js';
  import { SERIES_COLORS } from '../../core/palette.js';
  import * as pyr from '../../core/presets/pyramid.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { createReducedMotion } from '../motion.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';
  import PyramidControls from './PyramidControls.svelte';

  interface Props {
    records: ReadonlyArray<pyr.PopulationRecord>;
    groupALabel?: string;
    groupBLabel?: string;
    groupAColor?: string;
    groupBColor?: string;
    year?: number;
    initialYear?: number;
    onYearChange?: (year: number) => void;
    ageStep?: number;
    height?: number;
    formatValue?: (v: number) => string;
    formatStep?: (step: number) => string;
    formatCohort?: (birth: number) => string;
    formatAge?: (age: number, isZero: boolean) => string;
    formatY?: (value: number) => string;
    formatTooltipValue?: (value: number) => string;
    mode?: pyr.PyramidMode;
    showPlay?: boolean;
    showSlider?: boolean;
    playIntervalMs?: number;
    pinnedBirth?: number | null;
    ariaLabel?: string;
    emptyText?: string;
    empty?: string | Snippet;
    tooltip?: Snippet<[pyr.PopulationTooltipContext]>;
    class?: string;
    style?: string;
  }

  let {
    year = $bindable<number | undefined>(undefined),
    pinnedBirth = $bindable<number | null>(null),
    ...p
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  let hasAnimated = $state(false);
  let playing = $state(false);

  const hover = createHoverAnchor<number>();
  const motion = createReducedMotion();
  const xDomainSpring = new Spring<pyr.PyramidXDomain>({ x0: 0, x1: 100 }, { stiffness: 0.14, damping: 0.72 });
  const heightsSpring = new Spring<number[]>([], { stiffness: 0.14, damping: 0.72 });

  const mode = $derived<pyr.PyramidMode>(p.mode ?? 'overlay');
  const height = $derived(p.height ?? 340);
  const groupALabel = $derived(p.groupALabel ?? 'Cohort A');
  const groupBLabel = $derived(p.groupBLabel ?? 'Cohort B');
  const showPlay = $derived(p.showPlay ?? true);
  const fmtBase = $derived(p.formatValue ?? ((v: number) => formatSI(v, 1)));
  const fmtCohort = $derived(p.formatCohort ?? String);
  const fmtTipVal = $derived(p.formatTooltipValue ?? p.formatY ?? fmtBase);
  const safeColorA = $derived(safeColor(p.groupAColor, SERIES_COLORS[0]));
  const safeColorB = $derived(safeColor(p.groupBColor, SERIES_COLORS[1]));
  const model = $derived(pyr.buildPyramidModel(p.records, p.ageStep ?? 5, mode));
  const frame = $derived(pyr.resolvePyramidFrame(model, year, p.initialYear));
  const currentXDomain = $derived(hasAnimated ? xDomainSpring.current : frame.targetXDomain);
  const currentHeights = $derived(hasAnimated ? heightsSpring.current : frame.targetHeights);

  let prevBirthKey = '';
  $effect(() => {
    const instant = !hasAnimated || model.birthKey !== prevBirthKey || motion.reduced;
    prevBirthKey = model.birthKey;
    xDomainSpring.set(frame.targetXDomain, instant ? { instant: true } : undefined);
    heightsSpring.set(frame.targetHeights, instant ? { instant: true } : undefined);
    hasAnimated = true;
  });

  $effect(() => () => {
    xDomainSpring.set(xDomainSpring.current, { instant: true });
    heightsSpring.set(heightsSpring.current, { instant: true });
  });

  $effect(() => {
    if (!playing || !showPlay || model.years.length <= 1) return;
    const ms = Number.isFinite(p.playIntervalMs) && (p.playIntervalMs ?? 0) >= 100 ? (p.playIntervalMs ?? 900) : 900;
    const id = setInterval(() => applyYearByIndex((frame.activeYearIndex + 1) % model.years.length), ms);
    return () => clearInterval(id);
  });

  const colWidthPct = $derived((model.step / (currentXDomain.x1 - currentXDomain.x0 || 1)) * 100);
  const visibleCohorts = $derived(
    pyr.computeVisibleCohorts(model, frame.activeYear, currentXDomain, frame.targetXDomain, currentHeights)
  );
  const yTickViews = $derived(pyr.computeYTickViews(model, p.formatY ?? fmtBase));
  const ageSlotViews = $derived(pyr.computeAgeSlots(model.ages));
  const activeTooltip = $derived(pyr.computePyramidTooltip(model, frame.activeYear, hover.active));
  const tipLabels = $derived(
    activeTooltip ? pyr.formatPyramidLabels(model, activeTooltip, p.formatAge, p.formatCohort) : null
  );
  const legendItems = $derived([
    [safeColorA, groupALabel],
    [safeColorB, groupBLabel]
  ] as const);

  function applyYearByIndex(idx: number): void {
    if (model.years.length === 0) return;
    const nextYear = model.years[Math.max(0, Math.min(model.years.length - 1, idx))];
    if (nextYear === frame.activeYear) return;
    year = nextYear;
    p.onYearChange?.(nextYear);
  }

  function stepManual(idx: number): void {
    playing = false;
    applyYearByIndex(idx);
  }

  const togglePlay = () => {
    if (showPlay && model.years.length > 1) playing = !playing;
  };
  const togglePin = (birthYear: number) => {
    pinnedBirth = pinnedBirth === birthYear ? null : birthYear;
  };

  function handleContainerKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      if (pinnedBirth !== null) {
        e.preventDefault();
        pinnedBirth = null;
      }
      return;
    }
    if (e.target instanceof HTMLInputElement) return;
    const targetIdx = pyr.resolveStepKeyIndex(e.key, frame.activeYearIndex, model.years.length);
    if (targetIdx !== null) {
      e.preventDefault();
      stepManual(targetIdx);
      return;
    }
    const el = e.target as HTMLElement | null;
    if ((e.key === ' ' || e.key === 'Spacebar') && showPlay && model.years.length > 1) {
      if (el && (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button')) return;
      e.preventDefault();
      togglePlay();
    }
  }

  function handleCohortKeydown(e: KeyboardEvent, birthYear: number): void {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      togglePin(birthYear);
    }
  }

  function cohortAriaLabel(c: pyr.VisibleCohort): string {
    const { ageLabel, cohortLabel } = pyr.formatPyramidLabels(model, c, p.formatAge, p.formatCohort);
    return `${ageLabel}, ${cohortLabel}: ${groupALabel} ${fmtTipVal(c.exactA)}, ${groupBLabel} ${fmtTipVal(c.exactB)}`;
  }

  const enterCohort = (birthYear: number, el: Element, e?: PointerEvent) =>
    hover.enter(birthYear, el, e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? e : undefined);
  const moveCohort = (e: PointerEvent) => Number.isFinite(e.clientX) && Number.isFinite(e.clientY) && hover.move(e);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class={['cs-root cs-pyr', p.class ?? '']}
  style={p.style}
  bind:this={rootEl}
  role="region"
  tabindex="0"
  aria-label={p.ariaLabel ?? 'Population pyramid by birth cohort'}
  onkeydown={handleContainerKeydown}
>
  {#if model.years.length === 0}
    <EmptyState
      empty={p.empty ?? p.emptyText ?? 'No population data'}
      fallback="No population data"
      class="cs-pyr-empty"
    />
  {:else}
    <PyramidControls
      years={model.years}
      currentYear={frame.activeYear}
      activeIndex={frame.activeYearIndex}
      formatStep={p.formatStep ?? String}
      formatCohort={fmtCohort}
      {legendItems}
      {showPlay}
      showSlider={p.showSlider ?? true}
      {playing}
      {pinnedBirth}
      onStepTo={stepManual}
      onTogglePlay={togglePlay}
      onClearPin={() => (pinnedBirth = null)}
    />
    <div class="cs-pyr-body">
      <div class="cs-pyr-plot" style="height: {height}px">
        <div class="cs-pyr-grid" aria-hidden="true">
          {#each yTickViews as tick (tick.tick)}
            <div class="cs-pyr-gridline" style="bottom: {tick.bottomPct}%;"></div>
          {/each}
        </div>
        <div class={['cs-pyr-stage', mode === 'stacked' && 'is-stacked']} data-mode={mode}>
          {#each visibleCohorts as cohort (cohort.birthYear)}
            <div
              class={[
                'cs-pyr-col',
                hover.active === cohort.birthYear && 'is-hovered',
                pinnedBirth === cohort.birthYear && 'is-pinned',
                pinnedBirth !== null && pinnedBirth !== cohort.birthYear && 'is-dimmed'
              ]}
              style="left: {cohort.leftPct}%; width: {colWidthPct}%;"
              data-birth-year={cohort.birthYear}
              data-age={cohort.age}
              data-pinned={pinnedBirth === cohort.birthYear ? 'true' : undefined}
              data-dimmed={pinnedBirth !== null && pinnedBirth !== cohort.birthYear ? 'true' : undefined}
              role="button"
              aria-pressed={pinnedBirth === cohort.birthYear}
              tabindex={cohort.inActiveYear ? 0 : -1}
              aria-label={cohortAriaLabel(cohort)}
              onclick={() => togglePin(cohort.birthYear)}
              onkeydown={(e) => handleCohortKeydown(e, cohort.birthYear)}
              onpointerenter={(e) => enterCohort(cohort.birthYear, e.currentTarget, e)}
              onpointermove={moveCohort}
              onpointerleave={() => hover.clear()}
              onfocus={(e) => enterCohort(cohort.birthYear, e.currentTarget)}
              onblur={() => hover.clear()}
            >
              <div class="cs-pyr-bar cs-pyr-bar-a" style="bottom: 0%; height: {cohort.hAPct}%;">
                <span class="cs-pyr-bar-fill" style="background: {safeColorA};"></span>
              </div>
              <div class="cs-pyr-bar cs-pyr-bar-b" style="bottom: {cohort.bottomBPct}%; height: {cohort.hBPct}%;">
                <span class="cs-pyr-bar-fill" style="background: {safeColorB};"></span>
              </div>
              <span class="cs-pyr-byear">{fmtCohort(cohort.birthYear)}</span>
            </div>
          {/each}
        </div>
        <div class="cs-pyr-baseline" aria-hidden="true"></div>
      </div>
      <div class="cs-pyr-yaxis" style="height: {height}px" aria-hidden="true">
        {#each yTickViews as tick (tick.tick)}
          <span class="cs-pyr-ytick" style="bottom: {tick.bottomPct}%;">{tick.label}</span>
        {/each}
      </div>
    </div>
    <div class="cs-pyr-xaxis" aria-hidden="true">
      {#each ageSlotViews as slot (slot.age)}
        <span class="cs-pyr-xtick" style="left: {slot.leftPct}%; width: {slot.widthPct}%;">
          {(p.formatAge ?? pyr.defaultFormatAge)(slot.age, slot.isLast)}
        </span>
      {/each}
    </div>
    {#if activeTooltip && tipLabels}
      <div
        class="cs-tip cs-pyr-tip"
        role="tooltip"
        {@attach portalTooltip(rootEl)}
        {@attach placeTooltip(hover.pointer, hover.anchorEl, rootEl)}
      >
        {#if p.tooltip}
          {@render p.tooltip(activeTooltip)}
        {:else}
          <div class="cs-pyr-tip-head">
            <span>{tipLabels.ageLabel}</span>
            <span class="cs-pyr-tip-sub">{tipLabels.cohortLabel}</span>
          </div>
          {#each [
            [safeColorA, groupALabel, activeTooltip.groupA],
            [safeColorB, groupBLabel, activeTooltip.groupB]
          ] as const as [bg, label, val] (label)}
            <div class="cs-pyr-tip-row">
              <span class="cs-pyr-tip-label">
                <span class="cs-pyr-swatch" style="background: {bg};"></span>
                {label}
              </span>
              <span>{fmtTipVal(val)}</span>
            </div>
          {/each}
          {#if mode === 'stacked'}
            <div class="cs-pyr-tip-row cs-pyr-tip-total">
              <span>Total</span>
              <span>{fmtTipVal(activeTooltip.total)}</span>
            </div>
          {/if}
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .cs-pyr {
    width: 100%;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    user-select: none;
    outline: none;
  }
  .cs-pyr:focus-visible {
    outline: 2px solid var(--cs-series-1, #13acf0);
    outline-offset: 4px;
    border-radius: 4px;
  }
  .cs-pyr :global(.cs-pyr-empty) {
    color: var(--cs-text-muted, #64748b);
    padding: 16px;
  }
  .cs-pyr-body {
    display: flex;
    align-items: stretch;
  }
  .cs-pyr-plot {
    position: relative;
    flex: 1;
    min-width: 0;
  }
  .cs-pyr-grid,
  .cs-pyr-stage {
    position: absolute;
    inset: 0;
  }
  .cs-pyr-grid,
  .cs-pyr-baseline,
  .cs-pyr-bar,
  .cs-pyr-byear {
    pointer-events: none;
  }
  .cs-pyr-stage {
    overflow: hidden;
  }
  .cs-pyr-gridline {
    position: absolute;
    inset-inline: 0;
    border-top: 1px solid var(--cs-grid, #e2e8f0);
  }
  .cs-pyr-baseline {
    position: absolute;
    inset: auto 0 0;
    height: 1px;
    background: var(--cs-grid, #eee);
    z-index: 2;
  }
  .cs-pyr-tip-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .cs-pyr-swatch {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .cs-pyr-col {
    position: absolute;
    inset-block: 0;
    cursor: pointer;
    outline: none;
    transition: opacity 140ms ease;
  }
  .cs-pyr-col.is-dimmed {
    opacity: 0.38;
  }
  .cs-pyr-col.is-pinned {
    z-index: 2;
  }
  .cs-pyr-col.is-hovered,
  .cs-pyr-col:focus-visible {
    filter: brightness(1.06);
  }
  .cs-pyr-bar {
    position: absolute;
    left: calc(var(--cs-bar-gap, 2px) / 2);
    right: calc(var(--cs-bar-gap, 2px) / 2);
    border-radius: 2px 2px 0 0;
    overflow: hidden;
  }
  .cs-pyr-stage.is-stacked .cs-pyr-bar-a {
    border-radius: 0;
  }
  .cs-pyr-bar-fill {
    display: block;
    width: 100%;
    height: 100%;
    opacity: 0.56;
  }
  .cs-pyr-stage.is-stacked .cs-pyr-bar-fill {
    opacity: 0.88;
  }
  .cs-pyr-col.is-pinned .cs-pyr-bar {
    box-shadow: inset 0 0 0 1.5px var(--cs-text, #0f172a);
  }
  .cs-pyr-col.is-pinned .cs-pyr-bar-fill {
    opacity: 0.94;
  }
  .cs-pyr-byear {
    position: absolute;
    inset: auto 0 6px;
    text-align: center;
    font: 500 10px / 1 inherit;
    color: #fff;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    white-space: nowrap;
    overflow: hidden;
  }
  .cs-pyr-col.is-pinned .cs-pyr-byear {
    font-weight: 700;
  }
  .cs-pyr-yaxis {
    position: relative;
    flex: 0 0 48px;
  }
  .cs-pyr-xaxis {
    position: relative;
    height: 22px;
    margin: 5px 48px 0 0;
  }
  .cs-pyr-ytick,
  .cs-pyr-xtick {
    position: absolute;
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
    white-space: nowrap;
  }
  .cs-pyr-ytick {
    inset: auto 0 auto 8px;
    transform: translateY(50%);
    line-height: 1;
    text-align: right;
  }
  .cs-pyr-xtick {
    top: 0;
    text-align: center;
    line-height: 1.2;
  }
  .cs-pyr-tip {
    padding: 6px 9px;
    line-height: 1.35;
    min-width: 148px;
  }
  .cs-pyr-tip-head,
  .cs-pyr-tip-row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .cs-pyr-tip-head,
  .cs-pyr-tip-total {
    font-weight: 600;
  }
  .cs-pyr-tip-head {
    margin-bottom: 4px;
  }
  .cs-pyr-tip-sub {
    font-weight: 400;
    opacity: 0.75;
  }
  .cs-pyr-tip-total {
    margin-top: 4px;
    padding-top: 4px;
    border-top: 1px solid var(--cs-grid, #e2e8f0);
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-pyr-col {
      transition: none;
    }
  }
</style>
