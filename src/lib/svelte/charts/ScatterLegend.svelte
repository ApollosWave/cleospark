<script lang="ts">
  import type { PlottedScatterTrajectory, ScatterGroupItem, ScatterQuadrantBox } from '../../core/pareto.js';

  interface Props {
    zones: ReadonlyArray<ScatterQuadrantBox>;
    trajectories: ReadonlyArray<PlottedScatterTrajectory>;
    showPareto: boolean;
    paretoLabel: string;
    paretoColor: string;
    focusedFamily: string | null;
    familyColor?: string;
    groups: ReadonlyArray<ScatterGroupItem>;
    showLegend: boolean;
    activeGroup: string | null;
    onToggleGroup: (name: string) => void;
  }

  let {
    zones,
    trajectories,
    showPareto,
    paretoLabel,
    paretoColor,
    focusedFamily,
    familyColor,
    groups,
    showLegend,
    activeGroup,
    onToggleGroup
  }: Props = $props();

  const legendZones = $derived(zones.filter((z) => z.label && z.labelPosition === 'legend'));
  const legendTraj = $derived(trajectories.filter((t) => t.label));
</script>

{#if legendZones.length > 0 || legendTraj.length > 0 || showPareto || (focusedFamily && familyColor)}
  <div class="cs-sc-keys">
    {#each legendZones as z, zi (zi)}
      <span class="cs-sc-key">
        <span
          class="cs-sc-qbox"
          style="background: {z.color}; opacity: {Math.max(
            0.25,
            z.opacity * 2
          )}; border-color: {z.borderColor}; border-style: {z.borderStyle === 'dashed' ? 'dashed' : 'solid'}"
        ></span>
        {z.label}
      </span>
    {/each}
    {#each legendTraj as tr (tr.id)}
      <span class="cs-sc-key">
        <span class="cs-sc-tline" style="border-top: 2px {tr.dashed ? 'dashed' : 'solid'} {tr.color}"></span>
        {tr.label}
      </span>
    {/each}
    {#if focusedFamily && familyColor}
      <span class="cs-sc-key">
        <span class="cs-sc-fline" style="background: {familyColor}"></span>
        {focusedFamily}
      </span>
    {/if}
    {#if showPareto}
      <span class="cs-sc-key">
        <span class="cs-sc-pline" style="border-top-color: {paretoColor}"></span>
        {paretoLabel}
      </span>
    {/if}
  </div>
{/if}

{#if showLegend && groups.length > 0}
  <div class="cs-sc-legend">
    {#each groups as grp (grp.name)}
      <button
        type="button"
        class={[
          'cs-sc-leg-btn',
          activeGroup === grp.name && 'is-active',
          activeGroup && activeGroup !== grp.name && 'is-dim'
        ]}
        onclick={() => onToggleGroup(grp.name)}
      >
        <span class="cs-sc-dot" style="background: {grp.color}"></span>
        <span>{grp.name}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .cs-sc-keys,
  .cs-sc-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    font-size: 12px;
  }
  .cs-sc-key,
  .cs-sc-leg-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--cs-text, #0f172a);
  }
  .cs-sc-leg-btn {
    background: none;
    border: none;
    padding: 1px 4px;
    border-radius: 4px;
    font: inherit;
    cursor: pointer;
    transition: opacity 140ms ease;
  }
  .cs-sc-leg-btn.is-active {
    font-weight: 600;
    background: var(--cs-surface, #f8fafc);
  }
  .cs-sc-leg-btn.is-dim {
    opacity: 0.42;
  }
  .cs-sc-qbox {
    width: 11px;
    height: 11px;
    border-radius: 2px;
    border: 1px solid var(--cs-good, #10b981);
  }
  .cs-sc-fline {
    width: 14px;
    height: 2px;
    border-radius: 1px;
  }
  .cs-sc-pline {
    width: 18px;
    border-top: 2px dotted var(--cs-text, #0f172a);
  }
  .cs-sc-tline {
    width: 18px;
  }
  .cs-sc-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
</style>
