import type { ColumnarData, CurveType, SeriesKind, SeriesSpec, XDatum } from './types.js';

export interface RowSeriesAccessor<T> {
  id: string;
  label?: string;
  y: (row: T, index: number) => number | null | undefined;
  color?: string;
  yAxisId?: string;
  kind?: SeriesKind;
  curve?: CurveType;
}

export function fromRows<T>(
  rows: ReadonlyArray<T>,
  accessors: {
    x: (row: T, index: number) => XDatum;
    series: ReadonlyArray<RowSeriesAccessor<T>>;
  }
): ColumnarData {
  const x = new Array<XDatum>(rows.length);
  const ys: Array<Array<number | null | undefined>> = accessors.series.map(
    () => new Array<number | null | undefined>(rows.length)
  );

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    x[i] = accessors.x(row, i);
    for (let s = 0; s < accessors.series.length; s++) {
      ys[s][i] = accessors.series[s].y(row, i);
    }
  }

  const series: SeriesSpec[] = accessors.series.map((acc, s) => {
    const spec: SeriesSpec = { id: acc.id, y: ys[s] };
    if (acc.label !== undefined) spec.label = acc.label;
    if (acc.color !== undefined) spec.color = acc.color;
    if (acc.yAxisId !== undefined) spec.yAxisId = acc.yAxisId;
    if (acc.kind !== undefined) spec.kind = acc.kind;
    if (acc.curve !== undefined) spec.curve = acc.curve;
    return spec;
  });

  return { x, series };
}
