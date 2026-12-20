<script lang="ts">
  import PhaseBreakdown from '$lib/svelte/charts/PhaseBreakdown.svelte';

  import { COMPACT_PHASE_AUDITS, HERO_PHASE_AUDIT } from '../data-audit.js';
</script>

<section class="sub-card" data-demo="phase-breakdown">
  <h2 class="sub-title">Phase Breakdown with Savings Delta</h2>
  <p class="sub-desc">
    Proportional HTML/CSS phase bar with milestone drop rules, before-to-after savings arrows, and an automatic tick
    ruler.
  </p>

  <div class="audit-hero">
    <div class="audit-meta">{HERO_PHASE_AUDIT.route} | {HERO_PHASE_AUDIT.device}</div>
    <div class="audit-headline">
      <span class="audit-metric">{HERO_PHASE_AUDIT.metric}</span>
      <span class="audit-nums">
        <strong>{HERO_PHASE_AUDIT.before}</strong>
        <span class="audit-sep">-&gt;</span>
        <strong class="is-good">{HERO_PHASE_AUDIT.after}</strong>
      </span>
    </div>
    <PhaseBreakdown
      phases={HERO_PHASE_AUDIT.phases}
      markerLabel={HERO_PHASE_AUDIT.tag}
      afterValue={HERO_PHASE_AUDIT.afterValue}
      afterLabel={HERO_PHASE_AUDIT.afterLabel}
      unit="s"
      ariaLabel="LCP phase breakdown showing 2.35s reduced to 1.72s"
    />
  </div>

  <div class="audit-grid">
    {#each COMPACT_PHASE_AUDITS as card (card.host)}
      <div class="audit-mini">
        <div class="audit-mini-host"><strong>{card.host}</strong> | {card.device}</div>
        <div class="audit-mini-kpi">
          <span class="audit-mini-m">{card.metric}</span>
          <strong>{card.before}</strong>
          <span class={['audit-mini-st', `is-${card.statusTone}`]}>{card.status}</span>
          <span class="audit-sep">-&gt;</span>
          <strong class="is-good">{card.after}</strong>
        </div>
        <PhaseBreakdown
          phases={card.phases}
          markerLabel={card.metric}
          afterValue={card.afterValue}
          unit={card.unit}
          showPhaseLabels={false}
          tickCount={4}
          ariaLabel="{card.host} {card.metric} before and after breakdown"
        />
        <div class="audit-mini-fix">{card.fix}</div>
      </div>
    {/each}
  </div>
</section>

<style>
  .audit-hero {
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
    border-radius: 6px;
    padding: 16px 18px;
    margin-bottom: 14px;
  }
  .audit-meta {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: var(--cs-text-muted);
    margin-bottom: 6px;
  }
  .audit-headline {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 14px;
    margin-bottom: 10px;
  }
  .audit-metric {
    font-weight: 600;
    font-size: 14px;
    color: var(--cs-text);
  }
  .audit-nums {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    font-size: 20px;
    font-variant-numeric: tabular-nums;
  }
  .audit-nums .is-good,
  .audit-mini-kpi .is-good,
  .audit-mini-st.is-good,
  .audit-mini-fix {
    color: var(--cs-good);
  }
  .audit-sep {
    color: var(--cs-text-muted);
    font-size: 13px;
  }
  .audit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 12px;
  }
  .audit-mini {
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
    border-radius: 6px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .audit-mini-host {
    font-size: 12px;
    color: var(--cs-text-muted);
  }
  .audit-mini-host strong {
    color: var(--cs-text);
  }
  .audit-mini-kpi {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
    font-size: 15px;
    font-variant-numeric: tabular-nums;
  }
  .audit-mini-m,
  .audit-mini-st {
    font-size: 11px;
    font-weight: 600;
  }
  .audit-mini-m {
    color: var(--cs-text-muted);
  }
  .audit-mini-st.is-warn {
    color: var(--cs-warn);
  }
  .audit-mini-st.is-poor {
    color: var(--cs-poor);
  }
  .audit-mini-fix {
    font-size: 12px;
    padding-top: 2px;
  }
</style>
