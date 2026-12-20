<script lang="ts">
  import BulletNeedle from '$lib/svelte/charts/BulletNeedle.svelte';
  import SparkBar from '$lib/svelte/charts/SparkBar.svelte';
  import type { SparklineHoverInfo } from '$lib/svelte/charts/Sparkline.svelte';

  import {
    buildHistogram,
    CLS_THRESHOLDS,
    INP_THRESHOLDS,
    LCP_THRESHOLDS,
    MONTHS_12,
    PAGE_NEEDLE_ROWS,
    SITE_SPARK_ROWS
  } from '../data-audit.js';
  import MetricCardsSection from './MetricCardsSection.svelte';
  import PhaseAuditCard from './PhaseAuditCard.svelte';

  const fmtLcp = (v: number): string => `${v.toFixed(1)}s`;
  const fmtInp = (v: number): string => `${Math.round(v)}ms`;
  const fmtCls = (v: number): string => (v === 0 ? '0' : v.toFixed(2));
</script>

{#snippet histTip(
  title: string,
  host: string,
  kind: 'lcp' | 'inp' | 'cls',
  info: SparklineHoverInfo,
  fmt: (v: number) => string
)}
  {@const val = info.value ?? 0}
  {@const hist = buildHistogram(kind, val)}
  <div class="hist-tip">
    <div class="hist-head">
      <span class="hist-title">{title} <span class="hist-tag">p75</span></span>
      <span class="hist-date">{info.x}</span>
    </div>
    <div class="hist-val">{fmt(val)}</div>
    <div class="hist-sub">{host} | All devices</div>
    <div class="hist-bars">
      {#each hist.bins as bin, idx (idx)}
        <span class={['hist-bin', `is-${bin.tone}`]} style="height: {bin.height}%"></span>
      {/each}
      <span class="hist-pin" style="left: {hist.p75Pct}%"></span>
    </div>
    <div class="hist-ticks">
      {#each hist.ticks as t (t)}
        <span>{t}</span>
      {/each}
    </div>
    <div class="hist-legend">
      <span><i class="hl-dot is-good"></i> Good {hist.goodRule} <strong>{hist.goodPct.toFixed(1)}%</strong></span>
      <span><i class="hl-dot is-warn"></i> Impr. <strong>{hist.warnPct.toFixed(1)}%</strong></span>
      <span><i class="hl-dot is-poor"></i> Poor {hist.poorRule} <strong>{hist.poorPct.toFixed(1)}%</strong></span>
    </div>
  </div>
{/snippet}

<MetricCardsSection />

<PhaseAuditCard />

<section class="sub-card" data-demo="tracked-sparkbars">
  <h2 class="sub-title">Tracked Threshold SparkBars with Histogram Tooltip</h2>
  <p class="sub-desc">
    12-month bar columns on subtle column tracks, colored by threshold band. Hover any bar to inspect the bucketed
    distribution histogram.
  </p>
  <div class="table-scroll">
    <table class="sites-table">
      <thead>
        <tr>
          <th>Site</th>
          <th>LCP (12 mo)</th>
          <th>INP (12 mo)</th>
          <th>CLS (12 mo)</th>
        </tr>
      </thead>
      <tbody>
        {#each SITE_SPARK_ROWS as row (row.host)}
          <tr>
            <td class="site-cell">
              <strong>{row.name}</strong>
              <span>{row.host}</span>
            </td>
            <td>
              <div class="spark-cell">
                <SparkBar
                  values={row.lcp}
                  x={MONTHS_12}
                  width={132}
                  height={24}
                  min={0}
                  max={5}
                  barGap={0.18}
                  showTracks={true}
                  thresholds={LCP_THRESHOLDS}
                  ariaLabel="{row.name} monthly LCP"
                >
                  {#snippet tooltip(info)}
                    {@render histTip('Largest Contentful Paint', row.host, 'lcp', info, fmtLcp)}
                  {/snippet}
                </SparkBar>
                <span class="spark-val">{fmtLcp(row.lcp[row.lcp.length - 1])}</span>
              </div>
            </td>
            <td>
              <div class="spark-cell">
                <SparkBar
                  values={row.inp}
                  x={MONTHS_12}
                  width={132}
                  height={24}
                  min={0}
                  max={400}
                  barGap={0.18}
                  showTracks={true}
                  thresholds={INP_THRESHOLDS}
                  ariaLabel="{row.name} monthly INP"
                >
                  {#snippet tooltip(info)}
                    {@render histTip('Interaction to Next Paint', row.host, 'inp', info, fmtInp)}
                  {/snippet}
                </SparkBar>
                <span class="spark-val">{fmtInp(row.inp[row.inp.length - 1])}</span>
              </div>
            </td>
            <td>
              <div class="spark-cell">
                <SparkBar
                  values={row.cls}
                  x={MONTHS_12}
                  width={132}
                  height={24}
                  min={0}
                  max={0.3}
                  barGap={0.18}
                  showTracks={true}
                  thresholds={CLS_THRESHOLDS}
                  ariaLabel="{row.name} monthly CLS"
                >
                  {#snippet tooltip(info)}
                    {@render histTip('Cumulative Layout Shift', row.host, 'cls', info, fmtCls)}
                  {/snippet}
                </SparkBar>
                <span class="spark-val">{fmtCls(row.cls[row.cls.length - 1])}</span>
              </div>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<section class="sub-card" data-demo="bullet-needle-table">
  <h2 class="sub-title">Bullet Needle Table with Threshold Rails</h2>
  <p class="sub-desc">
    Right-aligned tabular readouts paired with stem-and-square markers across column-aligned dashed threshold rails.
  </p>
  <div class="table-scroll">
    <table class="needle-table">
      <thead>
        <tr>
          <th>Route</th>
          <th>LCP</th>
          <th>INP</th>
          <th>CLS</th>
          <th class="col-status">Status</th>
        </tr>
      </thead>
      <tbody>
        {#each PAGE_NEEDLE_ROWS as row (row.path)}
          <tr>
            <td class="needle-path">{row.path}</td>
            <td>
              <BulletNeedle
                value={row.lcp}
                max={5}
                thresholds={LCP_THRESHOLDS}
                formatValue={fmtLcp}
                valueWidth="38px"
                ariaLabel="{row.path} LCP"
              />
            </td>
            <td>
              <BulletNeedle
                value={row.inp}
                max={600}
                thresholds={INP_THRESHOLDS}
                formatValue={fmtInp}
                valueWidth="44px"
                ariaLabel="{row.path} INP"
              />
            </td>
            <td>
              <BulletNeedle
                value={row.cls}
                max={0.35}
                thresholds={CLS_THRESHOLDS}
                formatValue={fmtCls}
                valueWidth="34px"
                ariaLabel="{row.path} CLS"
              />
            </td>
            <td class="col-status">
              <span class={['status-tag', row.pass ? 'is-pass' : 'is-fail']}>{row.pass ? 'PASS' : 'FAIL'}</span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .table-scroll {
    overflow-x: auto;
    border: 1px solid var(--cs-grid);
    border-radius: 6px;
    background: var(--cs-bg);
  }
  .sites-table,
  .needle-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }
  .sites-table th,
  .needle-table th {
    text-align: left;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--cs-text-muted);
    background: var(--cs-surface);
    padding: 8px 12px;
    border-bottom: 1px solid var(--cs-grid);
  }
  .sites-table td,
  .needle-table td {
    padding: 9px 12px;
    border-bottom: 1px solid var(--cs-grid);
    vertical-align: middle;
  }
  .sites-table tbody tr:last-child td,
  .needle-table tbody tr:last-child td {
    border-bottom: none;
  }
  .site-cell {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 145px;
  }
  .site-cell span {
    font-size: 11px;
    color: var(--cs-text-muted);
  }
  .spark-cell {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 184px;
  }
  .spark-val {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    min-width: 40px;
    color: var(--cs-text);
  }
  .needle-path {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    color: var(--cs-text);
    white-space: nowrap;
  }
  .needle-table td:nth-child(2),
  .needle-table td:nth-child(3),
  .needle-table td:nth-child(4) {
    min-width: 140px;
  }
  .col-status {
    text-align: right;
    width: 66px;
  }
  .status-tag {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 3px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #ffffff;
  }
  .status-tag.is-pass {
    background: var(--cs-good);
  }
  .status-tag.is-fail {
    background: var(--cs-warn);
  }
  .hist-tip {
    width: 248px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-variant-numeric: tabular-nums;
  }
  .hist-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font-size: 11px;
  }
  .hist-title {
    font-weight: 600;
  }
  .hist-tag {
    padding: 1px 4px;
    border-radius: 2px;
    background: #334155;
    font-size: 10px;
    font-weight: 600;
  }
  .hist-date {
    opacity: 0.72;
  }
  .hist-val {
    font-size: 22px;
    font-weight: 700;
    line-height: 1.1;
  }
  .hist-sub {
    font-size: 11px;
    opacity: 0.72;
    padding-bottom: 4px;
    border-bottom: 1px solid #334155;
  }
  .hist-bars {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 1px;
    height: 46px;
    padding-top: 4px;
  }
  .hist-bin {
    flex: 1 1 0;
    min-height: 2px;
    border-radius: 1px 1px 0 0;
  }
  .hist-bin.is-good,
  .hl-dot.is-good {
    background: #10b981;
  }
  .hist-bin.is-warn,
  .hl-dot.is-warn {
    background: #f59e0b;
  }
  .hist-bin.is-poor,
  .hl-dot.is-poor {
    background: #e66060;
  }
  .hist-pin {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1.5px;
    background: #f8fafc;
  }
  .hist-ticks {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    opacity: 0.7;
  }
  .hist-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    font-size: 10.5px;
    padding-top: 2px;
  }
  .hl-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 1px;
    margin-right: 3px;
  }
</style>
