<script lang="ts">
  import benchmarksData from './benchmarks-data.json';

  const { environment, generatedAt, sizes, speeds, themeCssBytes } = benchmarksData;

  const fmtBytes = (n: number): string => `${n.toLocaleString('en-US')} B`;
  const fmtMs = (n: number): string => `${n.toFixed(2)} ms`;
</script>

<section class="bench" aria-label="Measured benchmarks">
  <div class="bench-head">
    <h2>Measured benchmarks</h2>
    <p>
      Live numbers from this build on {environment.cpu} (<code>{environment.platform}</code>, Node
      <code>{environment.node}</code>). Zero <code>&lt;canvas&gt;</code> elements in SSR output.
    </p>
  </div>

  <div class="bench-grid">
    <div class="bench-card">
      <h3>Bundle size (gzip level 9)</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Subpath</th>
              <th scope="col" class="num-col">JS</th>
              <th scope="col" class="num-col">Total</th>
              <th scope="col" class="num-col">Cap</th>
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            {#each sizes as row (row.name)}
              <tr>
                <td class="mono">{row.subpath}</td>
                <td class="num-col">{fmtBytes(row.jsBytes)}</td>
                <td class={['num-col', row.over && 'over']}>{fmtBytes(row.totalBytes)}</td>
                <td class="num-col muted">{fmtBytes(row.limitBytes)}</td>
                <td class={['muted', row.over && 'over']}>
                  {row.note}{row.over ? ' (over cap)' : ''}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>

    <div class="bench-card">
      <h3>Server and math speed</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col" class="num-col">Cold</th>
              <th scope="col" class="num-col">p50</th>
              <th scope="col" class="num-col">p95</th>
              <th scope="col" class="num-col">Output</th>
            </tr>
          </thead>
          <tbody>
            {#each speeds as row (row.task)}
              <tr>
                <td>{row.task}</td>
                <td class="num-col">{fmtMs(row.coldMs)}</td>
                <td class="num-col">{fmtMs(row.p50Ms)}</td>
                <td class="num-col">{fmtMs(row.p95Ms)}</td>
                <td class="num-col muted">{row.output}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <p class="bench-foot">
    Generated {generatedAt} with <code>npm run size:write</code> and <code>npm run bench</code>. Sizes use Vite (<code>
      es2022
    </code
    >) and esbuild minify with <code>svelte</code> externalized (<code>theme.css</code> is
    <code>{fmtBytes(themeCssBytes)}</code>). Speed tests run 30 warm passes after 1 cold pass (20 warm passes for
    quadtree build).
  </p>
</section>

<style>
  .bench {
    margin-bottom: 28px;
  }

  .bench-head {
    margin-bottom: 12px;
  }

  .bench-head h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }

  .bench-head p {
    margin: 0;
    font-size: 13px;
    color: var(--cs-text-muted);
  }

  .bench-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .bench-card {
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    padding: 12px 14px;
    min-width: 0;
  }

  .bench-card h3 {
    margin: 0 0 8px;
    font-size: 14px;
  }

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  th,
  td {
    padding: 5px 6px;
    border-bottom: 1px solid var(--cs-grid);
    text-align: left;
    vertical-align: top;
  }

  th {
    font-weight: 600;
    color: var(--cs-text-muted);
    white-space: nowrap;
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    white-space: nowrap;
  }

  .num-col {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .muted {
    color: var(--cs-text-muted);
  }

  .over {
    color: var(--cs-poor, #c93b3b);
  }

  .bench-foot {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--cs-text-muted);
  }
</style>
