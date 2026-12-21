// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  layoutLineage,
  LINEAGE_STATUS_COLORS,
  renderLineageSVG,
  traceLineageAncestry,
  type LineageData,
  type LineageEdgeInput,
  type LineageLayoutNode
} from '../../src/lib/lineage/index.js';
import LineageGraph, { type LineageTooltipContext } from '../../src/lib/svelte/charts/LineageGraph.svelte';

const pipelineData: LineageData = {
  stages: [
    { id: 'ingest', label: 'Ingest' },
    { id: 'build', label: 'Build' },
    { id: 'verify', label: 'Verify' },
    { id: 'deploy', label: 'Deploy' }
  ],
  nodes: [
    { id: 'src-main', stage: 'ingest', title: 'main@a1c4', subtitle: '48 files', status: 'winner' },
    { id: 'src-hotfix', stage: 'ingest', title: 'hotfix@90e2', subtitle: '3 files', status: 'historical' },
    { id: 'bld-linux', stage: 'build', title: 'linux-x64', subtitle: '42.1s', badge: 'cached', status: 'winner' },
    { id: 'bld-arm', stage: 'build', title: 'linux-arm64', subtitle: '51.8s', status: 'active' },
    { id: 'bld-legacy', stage: 'build', title: 'legacy-build', subtitle: '98.0s', status: 'historical' },
    { id: 'tst-e2e', stage: 'verify', title: 'e2e-suite', subtitle: '148/148 pass', status: 'winner' },
    { id: 'tst-canary', stage: 'verify', title: 'canary-smoke', subtitle: 'timeout 504', status: 'failed' },
    { id: 'rel-prod', stage: 'deploy', title: 'prod-us-east', subtitle: 'v2.14.0', badge: 'live', status: 'winner' }
  ],
  edges: [
    { source: 'src-main', target: 'bld-linux', status: 'winner' },
    { source: 'src-main', target: 'bld-arm', status: 'active' },
    { source: 'src-hotfix', target: 'bld-legacy', status: 'historical' },
    { source: 'bld-linux', target: 'tst-e2e', status: 'winner' },
    { source: 'bld-linux', target: 'tst-canary', status: 'failed' },
    { source: 'bld-arm', target: 'tst-e2e', status: 'active' },
    { source: 'tst-e2e', target: 'rel-prod', status: 'winner' }
  ]
};

describe('traceLineageAncestry & layoutLineage invariants', () => {
  // Failure mode: 1-hop traversal drops multi-hop ancestors/descendants or leaks unrelated sibling branches.
  it('traces full multi-hop upstream and downstream chain while excluding unrelated sibling branches', () => {
    const trace = traceLineageAncestry(pipelineData.edges, 'bld-linux');
    expect(trace.upstream).toBe(1);
    expect(trace.downstream).toBe(3);
    expect(trace.nodes).toEqual(new Set(['src-main', 'bld-linux', 'tst-e2e', 'tst-canary', 'rel-prod']));
    expect(trace.edges).toEqual(
      new Set(['src-main->bld-linux', 'bld-linux->tst-e2e', 'bld-linux->tst-canary', 'tst-e2e->rel-prod'])
    );
    expect(trace.nodes.has('src-hotfix')).toBe(false);
    expect(trace.nodes.has('bld-legacy')).toBe(false);
    expect(trace.nodes.has('bld-arm')).toBe(false);
    expect(trace.edges.has('src-main->bld-arm')).toBe(false);
    expect(trace.edges.has('src-hotfix->bld-legacy')).toBe(false);
  });

  // Failure mode: cycles or self-loops cause infinite BFS recursion/loops or double-count start node.
  it('terminates safely on cyclic edges and self-loops without hanging', () => {
    const cyclicEdges: LineageEdgeInput[] = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
      { source: 'c', target: 'a' },
      { source: 'a', target: 'a' }
    ];
    const trace = traceLineageAncestry(cyclicEdges, 'a');
    expect(trace.nodes).toEqual(new Set(['a', 'b', 'c']));
    expect(trace.edges).toEqual(new Set(['a->b', 'b->c', 'c->a', 'a->a']));
    expect(trace.upstream).toBe(2);
    expect(trace.downstream).toBe(2);
  });

  // Failure mode: cards overlap inside a stage or multi-edge nodes stack parallel edge endpoints on one Y pixel.
  it('computes stage counts, non-overlapping card coordinates, and distinct fanned anchor Y values', () => {
    const layout = layoutLineage(pipelineData);
    const num = '-?\\d+(?:\\.\\d+)?';
    const bezierRe = new RegExp(`^M ${num} ${num} C ${num} ${num}, ${num} ${num}, ${num} ${num}$`);

    expect(layout.stages.map((s) => [s.id, s.count])).toEqual([
      ['ingest', 2],
      ['build', 3],
      ['verify', 2],
      ['deploy', 1]
    ]);
    expect(layout.width).toBeGreaterThan(layout.stages[3].x);
    expect(layout.height).toBeGreaterThan(0);

    for (const stage of layout.stages) {
      const cards = layout.nodes.filter((n) => n.stage === stage.id).sort((a, b) => a.y - b.y);
      for (let i = 1; i < cards.length; i++) {
        expect(cards[i].y).toBeGreaterThanOrEqual(cards[i - 1].y + cards[i - 1].height + 10);
      }
    }

    const fromMain = layout.edges.filter((e) => e.source === 'src-main');
    expect(fromMain).toHaveLength(2);
    expect(fromMain[0].sy).not.toBe(fromMain[1].sy);
    const mainNode = layout.nodes.find((n) => n.id === 'src-main')!;
    for (const e of fromMain) {
      expect(e.sy).toBeGreaterThan(mainNode.y);
      expect(e.sy).toBeLessThan(mainNode.y + mainNode.height);
      expect(e.sx).toBe(mainNode.x + mainNode.width);
    }

    const intoE2e = layout.edges.filter((e) => e.target === 'tst-e2e');
    expect(intoE2e).toHaveLength(2);
    expect(intoE2e[0].ty).not.toBe(intoE2e[1].ty);

    const failedEdge = layout.edges.find((e) => e.key === 'bld-linux->tst-canary')!;
    expect(failedEdge.dashed).toBe(true);
    expect(failedEdge.color).toBe(LINEAGE_STATUS_COLORS.failed);
    for (const e of layout.edges) {
      expect(e.path).toMatch(bezierRe);
      expect(e.path).not.toContain('NaN');
    }
  });
});

describe('renderLineageSVG XSS & color safety', () => {
  // Failure mode: untrusted stage/title/subtitle or CSS color payloads inject raw HTML/attributes into SVG.
  it('escapes malicious script/attribute payloads and neutralizes invalid colors', () => {
    const evil: LineageData = {
      stages: [
        { id: 's" onload="x', label: '<script>alert(1)</script>' },
        { id: 's2', label: 'Stage "onload=1' }
      ],
      nodes: [
        {
          id: 'n1" onclick="evil',
          stage: 's" onload="x',
          title: '<script>steal()</script>',
          subtitle: '"onload=alert(2)',
          badge: '<img src=x>',
          status: 'winner',
          color: 'red;background:url(javascript:1)'
        },
        {
          id: 'n2',
          stage: 's2',
          title: 'Safe node',
          status: 'failed',
          color: 'blue;expression(1)'
        }
      ],
      edges: [
        {
          source: 'n1" onclick="evil',
          target: 'n2',
          status: 'failed',
          color: 'green;url(evil)'
        }
      ]
    };

    const svg = renderLineageSVG(evil, { ariaLabel: 'Pipe" onload="bad' });
    for (const bad of ['<script>', '<img', 'url(javascript', 'url(evil', 'expression(', ' onload="', ' onclick="']) {
      expect(svg).not.toContain(bad);
    }
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&quot;onload=');
    expect(svg).toContain(LINEAGE_STATUS_COLORS.winner);
    expect(svg).toContain(LINEAGE_STATUS_COLORS.failed);
    expect(svg).toContain('stroke-dasharray="4 3"');
    expect(svg).toContain('stroke-dasharray="3 2"');
  });
});

describe('LineageGraph Svelte component interactions and portaled tooltip', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: hover/click fails to dim unrelated branches, Escape leaves lock stuck, or tooltip is unportaled.
  it('previews on hover, locks ancestry on click, clears on Escape, and portals tooltip', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const selectedLog: Array<string | null> = [];
    const onselect = vi.fn((n: LineageLayoutNode | null) => selectedLog.push(n ? n.id : null));

    const handle = mount(LineageGraph, { target: host, props: { data: pipelineData, onselect } });
    flushSync();

    const card = (id: string) => host.querySelector<HTMLButtonElement>(`button[data-node-id="${id}"]`)!;
    const edge = (s: string, t: string) =>
      host.querySelector<SVGPathElement>(`path[data-source="${s}"][data-target="${t}"]`)!;

    card('bld-linux').dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    expect(card('src-main').classList.contains('is-active')).toBe(true);
    expect(card('rel-prod').classList.contains('is-active')).toBe(true);
    expect(card('src-hotfix').classList.contains('is-dimmed')).toBe(true);
    expect(edge('src-main', 'bld-linux').classList.contains('is-active')).toBe(true);
    expect(edge('src-hotfix', 'bld-legacy').classList.contains('is-dimmed')).toBe(true);

    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.parentElement).toBe(document.body);
    expect(host.querySelector('[role="tooltip"]')).toBeNull();
    expect(tip?.textContent).toContain('linux-x64');
    expect(tip?.textContent).toContain('42.1s');
    expect(tip?.textContent).toContain('Build');
    expect(tip?.textContent).toContain('1 upstream · 3 downstream');

    card('bld-linux').dispatchEvent(new Event('pointerleave', { bubbles: false }));
    flushSync();
    expect(host.querySelectorAll('.cs-lineage-card.is-dimmed')).toHaveLength(0);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    card('bld-linux').click();
    flushSync();
    expect(card('bld-linux').classList.contains('is-selected')).toBe(true);
    expect(card('bld-linux').getAttribute('aria-pressed')).toBe('true');
    expect(card('src-hotfix').classList.contains('is-dimmed')).toBe(true);

    card('src-hotfix').click();
    flushSync();
    expect(card('src-hotfix').classList.contains('is-selected')).toBe(true);
    expect(card('bld-legacy').classList.contains('is-active')).toBe(true);
    expect(card('rel-prod').classList.contains('is-dimmed')).toBe(true);

    card('src-hotfix').click();
    flushSync();
    expect(card('src-hotfix').classList.contains('is-selected')).toBe(false);
    expect(host.querySelectorAll('.cs-lineage-card.is-dimmed')).toHaveLength(0);

    card('bld-linux').click();
    flushSync();
    expect(card('bld-linux').classList.contains('is-selected')).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    expect(host.querySelectorAll('.cs-lineage-card.is-selected')).toHaveLength(0);
    expect(host.querySelectorAll('.cs-lineage-card.is-dimmed')).toHaveLength(0);
    expect(selectedLog).toEqual(['bld-linux', 'src-hotfix', null, 'bld-linux', null]);

    unmount(handle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: custom tooltip snippet or empty snippet override is ignored.
  it('renders custom portaled tooltip snippet and custom empty snippet', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const customTip = createRawSnippet<[LineageTooltipContext]>((getCtx) => ({
      render: () => {
        const ctx = getCtx();
        return `<div class="custom-lineage-tip">${ctx.node.id}:${ctx.upstream}/${ctx.downstream}</div>`;
      }
    }));

    const handle = mount(LineageGraph, {
      target: host,
      props: { data: pipelineData, tooltip: customTip }
    });
    flushSync();

    const targetCard = host.querySelector<HTMLButtonElement>('button[data-node-id="tst-e2e"]')!;
    targetCard.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();

    const tip = document.body.querySelector('[role="tooltip"]');
    expect(tip?.querySelector('.custom-lineage-tip')?.textContent).toBe('tst-e2e:3/1');
    unmount(handle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    const emptySnip = createRawSnippet(() => ({ render: () => '<div class="custom-empty">Empty DAG</div>' }));
    const emptyHandle = mount(LineageGraph, {
      target: host,
      props: { data: { stages: [], nodes: [], edges: [] }, empty: emptySnip }
    });
    flushSync();
    expect(host.querySelector('.custom-empty')?.textContent).toBe('Empty DAG');
    unmount(emptyHandle);
  });

  // Failure mode: global window Escape handler on LineageGraph clears selections on sibling instances when pressing Escape elsewhere.
  it('scopes Escape dismissal so pressing Escape inside another LineageGraph leaves sibling lock intact', () => {
    const hostA = document.body.appendChild(document.createElement('div'));
    const hostB = document.body.appendChild(document.createElement('div'));
    const handleA = mount(LineageGraph, { target: hostA, props: { data: pipelineData } });
    const handleB = mount(LineageGraph, { target: hostB, props: { data: pipelineData } });
    flushSync();
    try {
      const cardA = hostA.querySelector<HTMLButtonElement>('button[data-node-id="bld-linux"]')!;
      const cardB = hostB.querySelector<HTMLButtonElement>('button[data-node-id="src-main"]')!;
      cardA.click();
      cardB.click();
      flushSync();
      expect(cardA.classList.contains('is-selected')).toBe(true);
      expect(cardB.classList.contains('is-selected')).toBe(true);

      cardB.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      flushSync();
      expect(cardB.classList.contains('is-selected')).toBe(false);
      expect(cardA.classList.contains('is-selected')).toBe(true);
    } finally {
      unmount(handleA);
      unmount(handleB);
    }
  });
});
