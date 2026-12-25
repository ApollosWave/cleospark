<script lang="ts">
  import { untrack } from 'svelte';

  import type { FlameNode, FlameView } from '../../core/presets/flame.js';
  import { mountFlameGraph, type FlameHandle, type MountFlameOptions } from '../../flame/mount.js';
  import { renderFlameViewSSR } from '../../flame/render-views.js';

  interface Props extends Omit<MountFlameOptions, 'className' | 'inlineStyles'> {
    data: FlameNode;
    class?: string;
  }

  let {
    data,
    view = $bindable<FlameView | undefined>(undefined),
    focusId = $bindable<string | null>(null),
    query = $bindable(''),
    ...rest
  }: Props = $props();

  let mounted = $state(false);
  let handle: FlameHandle | null = null;
  let lastData: FlameNode | null = null;
  let lastOpts: Record<string, unknown> = {};

  const sameOpts = (a: Record<string, unknown>, b: Record<string, unknown>): boolean => {
    const ks = Object.keys(a);
    return ks.length === Object.keys(b).length && ks.every((k) => k.startsWith('on') || a[k] === b[k]);
  };

  const buildOpts = (): MountFlameOptions => ({
    ...rest,
    view: view ?? rest.direction ?? 'icicle',
    focusId,
    query,
    showReadout: rest.showReadout ?? true,
    className: rest.class ?? '',
    onZoomChange: (id, frame) => {
      focusId = id;
      lastOpts.focusId = id;
      rest.onZoomChange?.(id, frame);
    },
    onSearchChange: (q, pct, val) => {
      query = q;
      lastOpts.query = q;
      rest.onSearchChange?.(q, pct, val);
    },
    onViewChange: (v) => {
      view = v;
      lastOpts.view = v;
      rest.onViewChange?.(v);
    },
    onHover: (frame) => rest.onHover?.(frame)
  });

  function attach(el: HTMLDivElement) {
    mounted = true;
    const h = untrack(() => {
      const initOpts = buildOpts();
      lastData = data;
      lastOpts = initOpts as Record<string, unknown>;
      return mountFlameGraph(el, data, initOpts);
    });
    handle = h;
    return () => {
      handle = null;
      lastData = null;
      lastOpts = {};
      h.destroy();
    };
  }

  $effect(() => {
    const nextData = data;
    const dir = rest.direction;
    if (dir && dir !== lastOpts.direction && (!view || view === 'icicle' || view === 'flame')) {
      view = dir;
    }
    const nextOpts = buildOpts();
    if (!handle || (nextData === lastData && sameOpts(nextOpts as Record<string, unknown>, lastOpts))) {
      return;
    }
    lastData = nextData;
    lastOpts = nextOpts as Record<string, unknown>;
    handle.update(nextData, nextOpts);
  });
</script>

{#if !mounted}
  <div class="cs-flame-ssr">{@html renderFlameViewSSR(data, buildOpts())}</div>
{/if}
<div class="cs-flame-host" {@attach attach}></div>
