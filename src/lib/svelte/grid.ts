export interface GridOptions {
  horizontal?: boolean;
  vertical?: boolean;
  dashed?: boolean;
  layer?: 'back' | 'front';
  color?: string;
}

export type GridProp = boolean | GridOptions;

export interface ResolvedGrid {
  horizontal: boolean;
  vertical: boolean;
  dashed: boolean;
  layer: 'back' | 'front';
  color?: string;
}

export function resolveGrid(
  grid: GridProp | undefined,
  xAxisGrid?: boolean,
  yAxisGrid?: boolean,
  showGrid?: boolean
): ResolvedGrid {
  const g = typeof grid === 'object' ? grid : null;
  const on = typeof grid === 'boolean' ? grid : null;
  const def = on === null && !g && showGrid !== false;
  return {
    horizontal: on ?? (g ? (g.horizontal ?? true) : def && yAxisGrid !== false),
    vertical: on ?? (g ? (g.vertical ?? false) : def && xAxisGrid === true),
    dashed: g ? (g.dashed ?? false) : def && yAxisGrid === true,
    layer: g?.layer === 'front' ? 'front' : 'back',
    color: g?.color
  };
}
