import type { SyncGroup, SyncGroupOptions, SyncState, XDatum, ZoomRange } from './types.js';

export function createSyncGroup(opts?: SyncGroupOptions): SyncGroup {
  const syncZoom = opts?.syncZoom ?? true;
  const syncTooltips = opts?.syncTooltips ?? true;
  const tolerance = opts?.tolerance;
  let state: SyncState = { x: null, sourceId: null, zoomRange: null };
  const listeners = new Set<(next: SyncState) => void>();

  const notify = (): void => {
    for (const listener of listeners) {
      listener(state);
    }
  };

  return {
    syncZoom,
    syncTooltips,
    tolerance,
    getState(): SyncState {
      return state;
    },
    setCursor(x: XDatum | null, sourceId: string): void {
      if (!syncTooltips) return;
      state = { ...state, x, sourceId };
      notify();
    },
    setZoom(range: ZoomRange | null, sourceId: string): void {
      if (!syncZoom) return;
      state = { ...state, zoomRange: range, sourceId };
      notify();
    },
    subscribe(listener: (next: SyncState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
