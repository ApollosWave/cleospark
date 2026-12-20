<script lang="ts">
  import type { ExampleSlug } from './examples/catalog.js';

  interface Props {
    slug: ExampleSlug;
  }

  let { slug }: Props = $props();
</script>

<div class="pv" aria-hidden="true">
  {#if slug === 'seasonal-editorial'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <path d="M8 58H212M8 38H212M8 18H212" stroke="var(--cs-grid)" stroke-width="1" />
      <path
        d="M10 56L22 50L34 54L46 45L58 49L70 40L82 44L94 34L106 39L118 29L130 33L142 23L154 27L166 17L178 21L190 12L202 15L210 9"
        fill="none"
        stroke="var(--cs-text-muted)"
        stroke-width="1"
        stroke-dasharray="2 2"
        opacity="0.7"
      />
      <path
        d="M10 55L46 47L82 40L118 33L154 25L190 16L210 11"
        fill="none"
        stroke="var(--cs-series-1)"
        stroke-width="2"
      />
      <circle cx="118" cy="33" r="3" fill="var(--cs-series-1)" />
    </svg>
  {:else if slug === 'cohort-pyramid'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      {#each [14, 24, 34, 44, 54, 48, 42, 36, 30, 22] as h, i (i)}
        <rect x={16 + i * 19} y={62 - h} width="15" height={h} fill="var(--cs-series-2)" opacity="0.5" rx="1" />
        <rect
          x={16 + i * 19}
          y={62 - h * 0.72}
          width="15"
          height={h * 0.72}
          fill="var(--cs-series-1)"
          opacity="0.55"
          rx="1"
        />
      {/each}
    </svg>
  {:else if slug === 'spaghetti-highlight'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      {#each Array.from({ length: 18 }, (_, i) => i) as i (i)}
        <path
          d="M8 {14 + i * 2.8}C70 {18 + ((i * 7) % 30)},140 {10 + ((i * 11) % 32)},212 {12 + ((i * 5) % 28)}"
          fill="none"
          stroke="var(--cs-text-muted)"
          stroke-width="0.9"
          opacity="0.28"
        />
      {/each}
      <path d="M8 46C70 42,140 28,212 20" fill="none" stroke="var(--cs-series-1)" stroke-width="2" />
      <circle cx="118" cy="33" r="3" fill="var(--cs-series-1)" />
    </svg>
  {:else if slug === 'zoomable-treemap'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <rect x="8" y="8" width="96" height="56" rx="2" fill="var(--cs-series-1)" opacity="0.85" />
      <rect x="108" y="8" width="60" height="32" rx="2" fill="var(--cs-series-6)" opacity="0.85" />
      <rect x="172" y="8" width="40" height="32" rx="2" fill="var(--cs-series-3)" opacity="0.85" />
      <rect x="108" y="44" width="48" height="20" rx="2" fill="var(--cs-series-4)" opacity="0.85" />
      <rect x="160" y="44" width="52" height="20" rx="2" fill="var(--cs-series-2)" opacity="0.85" />
    </svg>
  {:else if slug === 'dual-y-combo'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <rect x="8" y="8" width="76" height="54" fill="var(--cs-good)" opacity="0.09" />
      <rect x="136" y="8" width="76" height="54" fill="var(--cs-warn)" opacity="0.09" />
      {#each [14, 34, 52, 42, 30, 22, 16, 12, 8] as h, i (i)}
        <rect x={12 + i * 22} y={62 - h} width="14" height={h} fill="var(--cs-series-1)" opacity="0.55" rx="1" />
      {/each}
      <path
        d="M14 14L40 20L66 28L92 38L118 46L144 52L170 56L204 60"
        fill="none"
        stroke="var(--cs-series-3)"
        stroke-width="2"
      />
    </svg>
  {:else if slug === 'stacked-spline-area'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <path d="M8 62L8 44C60 36,120 46,212 34L212 62Z" fill="var(--cs-series-1)" opacity="0.24" />
      <path d="M8 44C60 36,120 46,212 34L212 24C120 34,60 22,8 30Z" fill="var(--cs-series-2)" opacity="0.24" />
      <path d="M8 30C60 22,120 34,212 24L212 14C120 24,60 12,8 20Z" fill="var(--cs-series-4)" opacity="0.24" />
      <path d="M8 44C60 36,120 46,212 34" fill="none" stroke="var(--cs-series-1)" stroke-width="1.6" />
      <path d="M8 30C60 22,120 34,212 24" fill="none" stroke="var(--cs-series-2)" stroke-width="1.6" />
      <path d="M8 20C60 12,120 24,212 14" fill="none" stroke="var(--cs-series-4)" stroke-width="1.6" />
      <path d="M8 36H212" stroke="var(--cs-poor)" stroke-width="1" stroke-dasharray="3 3" opacity="0.55" />
    </svg>
  {:else if slug === 'tooltips-live'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <path d="M8 58H212M8 38H212M8 18H212" stroke="var(--cs-grid)" stroke-width="1" />
      <path
        d="M10 54L44 42L78 48L112 32L146 38L180 26L210 32"
        fill="none"
        stroke="var(--cs-text-muted)"
        stroke-width="1.2"
        stroke-dasharray="2 3"
        opacity="0.6"
      />
      <path
        d="M10 50L44 38L78 44L112 24L146 30L180 18L210 26"
        fill="none"
        stroke="var(--cs-series-1)"
        stroke-width="2"
      />
      <circle cx="112" cy="24" r="3.5" fill="var(--cs-series-1)" />
      <rect x="118" y="8" width="66" height="24" rx="3" fill="var(--cs-tooltip-bg)" />
      <rect x="124" y="14" width="32" height="4" rx="1" fill="var(--cs-tooltip-fg)" opacity="0.85" />
      <rect x="124" y="22" width="48" height="4" rx="1" fill="var(--cs-series-1)" />
    </svg>
  {:else if slug === 'sparklines-sync'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <path d="M10 28L40 20L70 24L100 14L130 22L160 12" fill="none" stroke="var(--cs-series-2)" stroke-width="1.8" />
      <path
        d="M160 12L185 16L210 18"
        fill="none"
        stroke="var(--cs-series-2)"
        stroke-width="1.4"
        stroke-dasharray="2 3"
        opacity="0.45"
      />
      <path
        d="M10 58L40 50L70 54L100 44L130 50L160 40L210 46"
        fill="none"
        stroke="var(--cs-series-1)"
        stroke-width="1.8"
      />
      <path d="M100 6V66" stroke="var(--cs-crosshair)" stroke-width="1" stroke-dasharray="2 2" />
      <circle cx="100" cy="14" r="2.6" fill="var(--cs-series-2)" />
      <circle cx="100" cy="44" r="2.6" fill="var(--cs-series-1)" />
    </svg>
  {:else if slug === 'bar-charts'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <path d="M8 58H212M8 36H212M8 14H212" stroke="var(--cs-grid)" stroke-width="1" stroke-dasharray="2 2" />
      {#each [46, 36, 28, 22, 18] as h, i (i)}
        <rect x={12 + i * 24} y={62 - h} width="16" height={h} fill="var(--cs-series-1)" opacity="0.85" rx="1" />
      {/each}
      <rect x="140" y="16" width="44" height="9" rx="1.5" fill="var(--cs-series-1)" />
      <rect x="186" y="16" width="22" height="9" rx="1.5" fill="var(--cs-series-2)" />
      <rect x="140" y="31" width="32" height="9" rx="1.5" fill="var(--cs-series-1)" />
      <rect x="174" y="31" width="28" height="9" rx="1.5" fill="var(--cs-series-2)" />
      <rect x="140" y="46" width="24" height="9" rx="1.5" fill="var(--cs-series-1)" />
      <rect x="166" y="46" width="18" height="9" rx="1.5" fill="var(--cs-series-2)" />
    </svg>
  {:else if slug === 'gauges-status'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <path
        d="M16 50A22 22 0 0 1 60 50"
        fill="none"
        stroke="var(--cs-grid)"
        stroke-width="5.5"
        stroke-linecap="round"
      />
      <path
        d="M16 50A22 22 0 0 1 48 31"
        fill="none"
        stroke="var(--cs-good)"
        stroke-width="5.5"
        stroke-linecap="round"
      />
      <path
        d="M74 50A22 22 0 0 1 118 50"
        fill="none"
        stroke="var(--cs-grid)"
        stroke-width="5.5"
        stroke-linecap="round"
      />
      <path
        d="M74 50A22 22 0 0 1 102 29"
        fill="none"
        stroke="var(--cs-warn)"
        stroke-width="5.5"
        stroke-linecap="round"
      />
      {#each Array.from({ length: 8 }, (_, i) => i) as i (i)}
        <rect
          x={132 + i * 9}
          y="22"
          width="6.5"
          height="14"
          rx="1"
          fill={i === 3 ? 'var(--cs-warn)' : i === 5 ? 'var(--cs-poor)' : 'var(--cs-good)'}
        />
      {/each}
      <circle cx="168" cy="52" r="11" fill="none" stroke="var(--cs-grid)" stroke-width="4" />
      <path
        d="M168 41A11 11 0 1 1 158 56"
        fill="none"
        stroke="var(--cs-series-2)"
        stroke-width="4"
        stroke-linecap="round"
      />
    </svg>
  {:else if slug === 'distribution-strips'}
    <div class="pv-strips">
      <div class="pv-bar">
        <span style="width: 70%; background: var(--cs-good);"></span>
        <span style="width: 19%; background: var(--cs-warn);"></span>
        <span style="width: 11%; background: var(--cs-poor);"></span>
        <i style="left: 66%;"></i>
      </div>
      {#each [82, 64, 52] as g, i (i)}
        <div class="pv-srow">
          <span style="width:{g}%;background:var(--cs-good)"></span>
          <span style="width:{Math.round((100 - g) * 0.6)}%;background:var(--cs-warn)"></span>
          <span style="width:{Math.round((100 - g) * 0.4)}%;background:var(--cs-poor)"></span>
        </div>
      {/each}
    </div>
  {:else if slug === 'pie-donut-linked'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <circle cx="68" cy="36" r="22" fill="none" stroke="var(--cs-series-2)" stroke-width="10" />
      <path d="M68 14A22 22 0 0 0 49 47" fill="none" stroke="var(--cs-series-1)" stroke-width="10" />
      <circle cx="152" cy="36" r="24" fill="var(--cs-series-2)" />
      <path d="M152 36L152 12A24 24 0 0 0 131 48Z" fill="var(--cs-series-1)" stroke="var(--cs-bg)" stroke-width="1.5" />
    </svg>
  {:else if slug === 'cohort-retention'}
    <div class="pv-cohort">
      {#each [1, 0.72, 0.52, 0.35, 0.22] as op, r (r)}
        <div class="pv-crow">
          {#each Array.from({ length: 6 - r }, (_, c) => c) as c (c)}
            <span style="opacity:{Math.max(0.18, op - c * 0.1)}"></span>
          {/each}
        </div>
      {/each}
    </div>
  {:else if slug === 'vertical-funnel'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <rect x="12" y="14" width="38" height="48" fill="var(--cs-series-1)" />
      <path d="M50 14C62 14,62 34,74 34L74 62L50 62Z" fill="var(--cs-series-1)" opacity="0.2" />
      <rect x="74" y="34" width="38" height="28" fill="var(--cs-series-1)" />
      <path d="M112 34C124 34,124 46,136 46L136 62L112 62Z" fill="var(--cs-series-1)" opacity="0.2" />
      <rect x="136" y="46" width="38" height="16" fill="var(--cs-series-1)" />
      <path d="M174 46C184 46,184 54,192 54L192 62L174 62Z" fill="var(--cs-series-1)" opacity="0.2" />
      <rect x="192" y="54" width="18" height="8" fill="var(--cs-series-1)" />
    </svg>
  {:else if slug === 'flows-lineage'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <rect x="8" y="10" width="5" height="22" rx="1" fill="var(--cs-series-2)" />
      <rect x="8" y="38" width="5" height="24" rx="1" fill="var(--cs-series-1)" />
      <path d="M13 21C44 21,48 24,78 24" fill="none" stroke="var(--cs-series-2)" stroke-width="11" opacity="0.28" />
      <path d="M13 50C44 50,48 44,78 44" fill="none" stroke="var(--cs-series-1)" stroke-width="11" opacity="0.28" />
      <rect x="78" y="12" width="5" height="46" rx="1" fill="var(--cs-series-4)" />
      <path d="M83 24C104 24,104 20,122 20" fill="none" stroke="var(--cs-good)" stroke-width="1.8" />
      <path
        d="M83 44C104 44,104 50,122 50"
        fill="none"
        stroke="var(--cs-poor)"
        stroke-width="1.4"
        stroke-dasharray="3 2"
      />
      <rect x="122" y="11" width="36" height="17" rx="2" fill="var(--cs-surface)" stroke="var(--cs-good)" />
      <rect
        x="122"
        y="42"
        width="36"
        height="17"
        rx="2"
        fill="var(--cs-surface)"
        stroke="var(--cs-poor)"
        stroke-dasharray="2 2"
      />
      <path d="M158 20C166 20,166 22,174 22" fill="none" stroke="var(--cs-good)" stroke-width="1.8" />
      <rect x="174" y="13" width="38" height="17" rx="2" fill="var(--cs-surface)" stroke="var(--cs-good)" />
      <rect x="174" y="42" width="38" height="17" rx="2" fill="var(--cs-surface)" stroke="var(--cs-series-1)" />
    </svg>
  {:else if slug === 'trace-geo'}
    <svg viewBox="0 0 220 72" aria-hidden="true">
      <rect x="10" y="12" width="84" height="7" rx="1.5" fill="var(--cs-series-2)" />
      <rect x="16" y="24" width="24" height="7" rx="1.5" fill="var(--cs-series-7)" />
      <rect x="22" y="36" width="18" height="7" rx="1.5" fill="var(--cs-series-3)" />
      <rect x="44" y="48" width="42" height="7" rx="1.5" fill="var(--cs-series-5)" />
      <rect x="64" y="58" width="28" height="6" rx="1.5" fill="var(--cs-series-4)" />
      <path d="M114 16L142 14L146 26L132 32L118 28Z" fill="var(--cs-series-1)" />
      <path d="M134 36L148 38L144 56L136 52Z" fill="var(--cs-series-1)" opacity="0.55" />
      <path d="M156 16L198 14L206 32L170 36L158 26Z" fill="var(--cs-series-1)" opacity="0.72" />
      <path d="M182 44L204 42L206 54L186 56Z" fill="var(--cs-series-1)" opacity="0.45" />
    </svg>
  {/if}
</div>

<style>
  .pv {
    height: 72px;
    border-radius: 4px;
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    overflow: hidden;
  }

  .pv svg {
    width: 100%;
    height: 100%;
    display: block;
  }

  .pv-bar {
    position: relative;
    display: flex;
    height: 10px;
    border-radius: 3px;
    overflow: visible;
    margin-bottom: 4px;
  }

  .pv-bar span:first-child {
    border-radius: 3px 0 0 3px;
  }

  .pv-bar span:nth-child(3) {
    border-radius: 0 3px 3px 0;
  }

  .pv-bar i {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    background: var(--cs-text);
  }

  .pv-strips {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 0 10px;
  }

  .pv-srow {
    display: flex;
    height: 6px;
    border-radius: 2px;
    overflow: hidden;
  }

  .pv-cohort {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 0 14px;
  }

  .pv-crow {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 3px;
  }

  .pv-crow span {
    height: 9px;
    border-radius: 1px;
    background: var(--cs-series-2);
  }
</style>
