import { describe, expect, it } from 'vitest';

import {
  aggregateFlameTable,
  buildSandwich,
  layoutFlame,
  parseFoldedStacks,
  renderFlameGraph,
  renderFlameViewSSR,
  type FlameNode
} from '../../src/lib/flame/index.js';

const SAMPLE_TREE: FlameNode = {
  id: 'root',
  name: 'root',
  value: 100,
  children: [
    {
      id: 'req',
      name: 'OrdersController#show',
      module: 'App',
      file: 'app/orders.rb',
      line: 12,
      value: 70,
      diff: 0.25,
      children: [
        {
          id: 'sql',
          name: 'ActiveRecord::Querying#find_by_sql',
          module: 'ActiveRecord',
          file: 'ar/query.rb',
          line: 44,
          value: 45,
          diff: 0.4,
          children: [
            { id: 'pg', name: 'PG::Connection#exec', module: 'PG', file: 'pg.c', line: 91, value: 30, diff: 0.5 }
          ]
        },
        { id: 'view', name: 'ActionView#render', module: 'ActionView', value: 20, diff: -0.2 }
      ]
    },
    { id: 'gc', name: 'GC.start', module: 'RubyVM', value: 30, diff: -0.1 }
  ]
};

describe('cleospark/flame core parser, layout, table, sandwich, and SSR', () => {
  // Failure mode: folded-stack parser drops spaces in C++/Ruby frame names, miscomputes selfValue, or throws on junk.
  it('parses Brendan Gregg folded stacks with CRLF, comments, frame spaces, and parent self-time', () => {
    const folded = [
      '# vernier folded export',
      '',
      'main;std::vector<int>::push_back(int const&) 40',
      'main;std::vector<int>::push_back(int const&);malloc 15',
      'main;gc_sweep 25',
      'bad_line_no_weight',
      'zero_weight;a 0',
      'neg_weight;b -5'
    ].join('\r\n');

    const root = parseFoldedStacks(folded);
    expect(root.name).toBe('root');
    expect(root.value).toBe(80);
    expect(root.children).toHaveLength(1);
    const main = root.children![0];
    expect(main.name).toBe('main');
    expect(main.value).toBe(80);
    expect(main.selfValue).toBe(0);

    const push = main.children!.find((c) => c.name === 'std::vector<int>::push_back(int const&)')!;
    expect(push.value).toBe(55);
    expect(push.selfValue).toBe(40);
    expect(push.children![0].name).toBe('malloc');
    expect(push.children![0].value).toBe(15);

    expect(parseFoldedStacks('').value).toBe(0);
  });

  // Failure mode: zooming leaves focused frame < 100%, loses dimmed ancestors, leaks outside siblings, or skips pruning.
  it('computes deterministic icicle layout with focusId zoom and minWidthPct pruning', () => {
    const full = layoutFlame(SAMPLE_TREE);
    expect(full.totalValue).toBe(100);
    expect(full.maxDepth).toBe(3);
    const sql = full.frames.find((f) => f.id === 'sql')!;
    expect(sql.widthPct).toBeCloseTo(45, 5);
    expect(sql.selfValue).toBe(15);
    expect(sql.selfPct).toBeCloseTo(15, 5);

    const zoomed = layoutFlame(SAMPLE_TREE, { focusId: 'req' });
    expect(zoomed.focusId).toBe('req');
    expect(zoomed.frames.find((f) => f.id === 'gc')).toBeUndefined();
    const rootFrame = zoomed.frames.find((f) => f.id === 'root')!;
    const reqFrame = zoomed.frames.find((f) => f.id === 'req')!;
    const zoomedSql = zoomed.frames.find((f) => f.id === 'sql')!;
    expect(rootFrame.isAncestor).toBe(true);
    expect(rootFrame.widthPct).toBe(100);
    expect(reqFrame.isFocused).toBe(true);
    expect(reqFrame.widthPct).toBe(100);
    expect(zoomedSql.widthPct).toBeCloseTo((45 / 70) * 100, 4);
    expect(zoomedSql.totalPct).toBeCloseTo(45, 4);

    const pruned = layoutFlame(SAMPLE_TREE, { minWidthPct: 25 });
    expect(pruned.frames.some((f) => f.id === 'view')).toBe(false);
    expect(pruned.frames.some((f) => f.id === 'sql')).toBe(true);

    // NaN minWidthPct must fall back to default (0.15), never prune all children
    const nanMin = layoutFlame(SAMPLE_TREE, { minWidthPct: Number.NaN });
    expect(nanMin.frames).toHaveLength(full.frames.length);
  });

  // Failure mode: overlapping parent + child matches double-count matchedPct above 100%, or invalid regex crashes.
  it('computes non-double-counted matchedPct across nested matches and handles regex safely', () => {
    const nested: FlameNode = {
      id: 'r',
      name: 'root',
      value: 100,
      children: [
        {
          id: 'p',
          name: 'sql_outer',
          value: 60,
          children: [{ id: 'c', name: 'sql_inner', value: 40 }]
        },
        { id: 'o', name: 'render', value: 40 }
      ]
    };

    const sub = layoutFlame(nested, { query: 'sql' });
    expect(sub.hasQuery).toBe(true);
    expect(sub.matchedValue).toBe(60);
    expect(sub.matchedPct).toBeCloseTo(60, 5);
    expect(sub.frames.filter((f) => f.isMatched).map((f) => f.id)).toEqual(['p', 'c']);

    const rx = layoutFlame(SAMPLE_TREE, { query: '/(activerecord|actionview)/i' });
    expect(rx.matchedValue).toBe(65);
    expect(rx.matchedPct).toBeCloseTo(65, 5);

    // Synthetic root must never match search ("r", "root") or inflate matchedPct to 100%
    const searchRoot = layoutFlame(SAMPLE_TREE, { query: 'root' });
    expect(searchRoot.matchedPct).toBe(0);
    expect(searchRoot.frames.find((f) => f.isRoot)?.isMatched).toBe(false);

    // Zoomed ancestor bars must not highlight yellow while matchedPct is 0%
    const zoomedAnc = layoutFlame(SAMPLE_TREE, { focusId: 'sql', query: 'OrdersController' });
    expect(zoomedAnc.matchedPct).toBe(0);
    expect(zoomedAnc.frames.find((f) => f.id === 'req')?.isMatched).toBe(false);

    expect(() => layoutFlame(SAMPLE_TREE, { query: '/[unclosed/' })).not.toThrow();
  });

  // Failure mode: recursive stacks double-count totalValue > 100%, root-name frames zero out, or sandwich drops metadata.
  it('handles recursion, root-name collisions, and metadata preservation in table and sandwich views', () => {
    const recursive: FlameNode = {
      id: 'root',
      name: 'root',
      value: 100,
      children: [
        {
          id: 'a1',
          name: 'fib',
          value: 80,
          children: [
            {
              id: 'a2',
              name: 'fib',
              value: 50,
              children: [{ id: 'leaf', name: 'add', value: 20 }]
            }
          ]
        },
        { id: 'b', name: 'io_wait', value: 20 }
      ]
    };

    const byTotal = aggregateFlameTable(recursive, { sortBy: 'total' });
    const fibRow = byTotal.find((r) => r.name === 'fib')!;
    expect(fibRow.totalValue).toBe(80);
    expect(fibRow.totalPct).toBeCloseTo(80, 5);
    expect(fibRow.selfValue).toBe(60);
    expect(fibRow.calls).toBe(2);

    // Child frame named 'root' must NOT be treated as recursive duplicate or hijacked by synthetic root in Sandwich
    const rootTree = parseFoldedStacks('root;work 50\nother 50');
    const rootNamed = aggregateFlameTable(rootTree);
    const childRoot = rootNamed.find((r) => r.name === 'root')!;
    expect(childRoot.totalValue).toBe(50);
    expect(childRoot.totalPct).toBeCloseTo(50, 5);
    const rootSw = buildSandwich(rootTree, 'root')!;
    expect(rootSw.targetValue).toBe(50);
    expect(rootSw.targetPct).toBeCloseTo(50, 5);
    expect(rootSw.callees.frames.some((f) => f.node.name === 'other')).toBe(false);

    // Sandwich preserves metadata, computes callee % against profile total, and ignores hidden depth-0 root in search
    const sw = buildSandwich(SAMPLE_TREE, 'ActiveRecord::Querying#find_by_sql', { query: 'pg.c', colorMode: 'diff' })!;
    expect(sw.targetPct).toBeCloseTo(45, 5);
    expect(sw.selfPct).toBeCloseTo(15, 5);
    const caller = sw.callers.frames.find((f) => f.node.name === 'OrdersController#show')!;
    const callee = sw.callees.frames.find((f) => f.node.name === 'PG::Connection#exec')!;
    expect(caller.node.file).toBe('app/orders.rb');
    expect(callee.node.file).toBe('pg.c');
    expect(callee.node.line).toBe(91);
    expect(callee.totalPct).toBeCloseTo(30, 5);
    expect(callee.isMatched).toBe(true);
    expect(callee.color).toContain('--cs-poor');

    const leafSw = buildSandwich(SAMPLE_TREE, 'PG::Connection#exec', { query: 'PG' })!;
    expect(leafSw.callers.matchedPct).toBe(0);
    expect(leafSw.callees.matchedPct).toBe(0);

    // Single-node tree works in Table and Sandwich; duplicate IDs and inflated selfValue are normalized cleanly
    const solo: FlameNode = { name: 'only_fn', value: 42 };
    expect(aggregateFlameTable(solo)).toHaveLength(1);
    expect(buildSandwich(solo, 'only_fn')?.targetName).toBe('only_fn');
    const dupIds = layoutFlame({
      id: 'r',
      name: 'root',
      value: 100,
      children: [
        { id: 'dup', name: 'branchA', value: 60 },
        { id: 'dup', name: 'branchB', value: 40 }
      ]
    });
    expect(new Set(dupIds.frames.map((f) => f.id)).size).toBe(3);
    const clampedSelf = aggregateFlameTable({
      name: 'root',
      value: 100,
      children: [{ name: 'p', value: 100, selfValue: 90, children: [{ name: 'c', value: 80 }] }]
    });
    expect(clampedSelf.reduce((s, r) => s + r.selfPct, 0)).toBeCloseTo(100, 5);

    const fallbackSw = buildSandwich(SAMPLE_TREE, 'NonExistentFunction')!;
    expect(fallbackSw).not.toBeNull();
    // GC.start and PG::Connection#exec tie at 30 self-samples; deterministic tie-break selects GC.start
    expect(fallbackSw.targetName).toBe('GC.start');
  });

  // Failure mode: SSR leaks NaN/XSS, fails to invert flame direction, skips color modes, or drops table/sandwich SSR.
  it('renders zero-JS SSR HTML cleanly with strict XSS escaping, distinct color modes, and NaN guards', () => {
    const hostile: FlameNode = {
      id: 'r"><script>alert(1)</script>',
      name: '<img src=x onerror=alert(1)>',
      file: '"><svg onload=alert(1)>',
      value: 50,
      children: [{ id: 'c1', name: 'safe_child', value: 50 }]
    };

    const icicle = renderFlameGraph(SAMPLE_TREE, {
      direction: 'icicle',
      unit: 'ms',
      showReadout: true,
      rowHeight: Number.NaN
    });
    expect(icicle).toContain('role="region"');
    expect(icicle).toContain('data-frame-id="sql"');
    expect(icicle).toContain('--cs-flame-root:#b4a7e8');
    expect(icicle).toContain('top:0px;height:22px');
    expect(icicle).not.toContain('NaN');
    expect(icicle).not.toContain('linear-gradient');

    const inverted = renderFlameGraph(SAMPLE_TREE, { direction: 'flame', rowHeight: 20 });
    expect(inverted).toContain('data-frame-id="root"');
    expect(inverted).toContain('top:60px;height:20px');

    const escaped = renderFlameGraph(hostile, {
      ariaLabel: '" onclick="alert(1)',
      theme: '" onmouseover="alert(1)' as 'light'
    });
    expect(escaped).not.toContain('<script>');
    expect(escaped).not.toContain('<img src=x');
    expect(escaped).not.toContain('<svg ');
    expect(escaped).not.toContain('onclick="alert(1)"');
    expect(escaped).not.toContain('onmouseover=');
    expect(escaped.split('</style>')[1]).not.toContain('data-theme=');
    expect(escaped).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(escaped).toContain('&quot; onclick=&quot;alert(1)');

    // Distinct color modes
    expect(layoutFlame(SAMPLE_TREE, { colorMode: 'monochrome' }).frames.find((f) => f.id === 'pg')!.color).toBe(
      'var(--cs-flame-bar,#dde3ec)'
    );
    expect(layoutFlame(SAMPLE_TREE, { colorMode: 'module' }).frames.find((f) => f.id === 'pg')!.color).toContain(
      'color-mix(in srgb,var(--cs-series-'
    );
    expect(layoutFlame(SAMPLE_TREE, { colorMode: 'self-heat' }).frames.find((f) => f.id === 'pg')!.color).toContain(
      '--cs-poor'
    );
    expect(layoutFlame(SAMPLE_TREE, { colorMode: 'diff' }).frames.find((f) => f.id === 'pg')!.color).toContain(
      '--cs-poor'
    );
    expect(layoutFlame(SAMPLE_TREE, { colorMode: 'diff' }).frames.find((f) => f.id === 'view')!.color).toContain(
      '--cs-good'
    );

    // View-aware SSR renders Table, Sandwich, inlineStyles: false, Matched readout, and emptyText cleanly
    expect(renderFlameViewSSR(SAMPLE_TREE, { view: 'table', unit: 'ms' })).toContain('<table class="cs-fl-table">');
    expect(renderFlameViewSSR(SAMPLE_TREE, { view: 'sandwich', sandwichTarget: 'OrdersController#show' })).toContain(
      'cs-fl-sw-mid'
    );
    const noStyle = renderFlameViewSSR(SAMPLE_TREE, {
      view: 'icicle',
      query: 'PG',
      showReadout: true,
      inlineStyles: false
    });
    expect(noStyle).not.toContain('<style>');
    expect(noStyle).toContain('Matched: 30.0%');
    expect(renderFlameViewSSR({ name: 'root', value: 0 }, { view: 'table', emptyText: 'Custom empty' })).toContain(
      'Custom empty'
    );
  });

  // Failure mode: 5,000-frame deep recursive stacks blow JS call stack, or 20k+ nodes stall layoutFlame.
  it('lays out deep 5,000-frame stacks and 20k+ node profiles without stack overflow', () => {
    const deep = parseFoldedStacks(`${Array.from({ length: 5000 }, (_, i) => `f${i}`).join(';')} 10`);
    expect(layoutFlame(deep).maxDepth).toBe(5000);
    expect(aggregateFlameTable(deep)).toHaveLength(5000);
    expect(buildSandwich(deep, 'f2500')?.targetValue).toBe(10);

    const lines: string[] = [];
    for (let b = 0; b < 400; b++) {
      for (let s = 0; s < 50; s++) {
        lines.push(`w_${b % 20};h_${b};svc_${s % 10};leaf_${b}_${s} ${(b % 7) + 1}`);
      }
    }
    const tree = parseFoldedStacks(lines.join('\n'));
    const t0 = performance.now();
    const lay = layoutFlame(tree, { minWidthPct: 0.15 });
    const elapsed = performance.now() - t0;

    expect(lay.totalValue).toBeGreaterThan(50_000);
    expect(lay.frames.length).toBeGreaterThan(20);
    expect(lay.frames.length).toBeLessThan(1000);
    expect(elapsed).toBeLessThan(50);
  });
});
