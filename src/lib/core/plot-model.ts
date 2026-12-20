import { assignAnnotationLanes } from './annotations.js';
import type { VerticalAnnotationPlacement } from './annotations.js';
import { safeColor } from './escape.js';
import { clamp, isFin, minMaxFinite } from './num.js';
import { STATUS_COLORS, seriesColor } from './palette.js';
import { createBandScale, createScale, inferXScaleType, resolveXIndices, resolveYDomain, toEpochMs } from './scales.js';
import type { BandScale, NumericScale } from './scales.js';
import { stackSeries } from './stack.js';
import { logTicks, niceTicks, resolveAxisTicks, timeTicks } from './ticks.js';
import type { SeriesSpec, StaticChartSpec, XDatum } from './types.js';

export const DEFAULT_EMPTY_TEXT = 'No data for this date range';
export const DEFAULT_WIDTH_PX = 640;

export type ChartKind = NonNullable<StaticChartSpec['kind']>;
export type RenderKind = 'line' | 'area' | 'stacked-area' | 'diverging-area' | 'bar' | 'scatter';
export type PlotLayoutSpec = StaticChartSpec & { autoScaleY?: boolean };

export interface RenderedSeriesData {
  s: SeriesSpec;
  eff: RenderKind;
  c: string;
  ys: Array<number | null>;
  z: number;
  y0?: number[];
  y1?: number[];
  cy?: Array<number | null>;
}

export type RenderedZone = readonly [
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  opacity: number,
  label?: string
];
export type PlotTick = readonly [pos: number, value: XDatum];

export interface PlotLayout {
  empty: boolean;
  xSc: NumericScale | null;
  xi: number[];
  xc: number[];
  xn: number[];
  xb: readonly [number, number] | null;
  yt: Map<string, number[]>;
  xt: PlotTick[];
  dy: string;
  vis: SeriesSpec[];
  sd: RenderedSeriesData[];
  bi: number[];
  bw: number;
  zs: RenderedZone[];
  vl: VerticalAnnotationPlacement[];
  xOf: (v: XDatum) => number;
  yAt: (id?: string) => NumericScale;
}

export const formatX = (spec: StaticChartSpec, d: XDatum, fallback: string): string =>
  spec.formatX ? spec.formatX(d) : spec.xAxis?.format ? spec.xAxis.format(d) : fallback;

export function buildPlotLayout(spec: PlotLayoutSpec, widthPx = DEFAULT_WIDTH_PX): PlotLayout {
  const kind: ChartKind = spec.kind ?? (spec.stacked ? 'stacked-area' : 'line');
  const rawX = spec.data.x;
  const { xAxis: xa, yAxis, yAxes, zoomRange } = spec;
  const xType = inferXScaleType(rawX, xa?.scale);
  const vis = spec.data.series.filter((s) => s.visible !== false);
  let xi = resolveXIndices(rawX, zoomRange ?? null, xType);
  const empty = !rawX.length || !xi.length || !vis.length || !vis.some((s) => xi.some((i) => isFin(s.y[i])));

  let xSc: NumericScale | null = null;
  let band: BandScale | null = null;
  let xc: number[] = [];
  let xn: number[] = [];
  let xb: readonly [number, number] | null = null;
  const ySc = new Map<string, NumericScale>();
  const yt = new Map<string, number[]>();
  const xt: PlotTick[] = [];
  const dy = yAxis?.id ?? (yAxes ? Object.keys(yAxes)[0] : undefined) ?? 'default';
  let sd: RenderedSeriesData[] = [];
  const bi: number[] = [];
  let bw = 1;
  const zs: RenderedZone[] = [];
  let vl: VerticalAnnotationPlacement[] = [];

  const xOf = (v: XDatum): number => (band ? band(String(v)) + band.bandwidth / 2 : xSc ? xSc(toEpochMs(v)) : 50);
  const yAt = (id?: string): NumericScale => ySc.get(id ?? dy) ?? ySc.get(dy)!;

  if (empty) {
    xi = [];
  } else {
    const xv = xi.map((i) => rawX[i]);
    if (xType === 'band') {
      band = createBandScale(xv.map(String), [0, 100], 0.2);
      xb = [0, rawX.length - 1];
      xn = xi;
    } else {
      xn = xv.map(toEpochMs);
      const logX = xType === 'log';
      const bnd = (ns: number[]): [number, number] | null => minMaxFinite(logX ? ns.filter((n) => n > 0) : ns);
      const vb = bnd(xn);
      const all = (zoomRange ? bnd(rawX.map(toEpochMs)) : vb) ?? (logX ? ([1, 10] as const) : ([0, 1] as const));
      xb = [xa?.min ?? all[0], xa?.max ?? all[1]];
      xSc = createScale(xType, zoomRange ? (vb ?? all) : xb, [0, 100]);
    }
    xc = xv.map(xOf);

    const isStacked = kind === 'stacked-area' || Boolean(spec.stacked);
    const axisId = (s: SeriesSpec): string => s.yAxisId ?? dy;
    const yDomIdx = spec.autoScaleY === false && zoomRange ? rawX.map((_, i) => i) : xi;

    for (const id of new Set([dy, ...vis.map(axisId)])) {
      const list = vis.filter((s) => axisId(s) === id);
      const cfg = (yAxes && yAxes[id]) || yAxis;
      const includeZero = /area|bar/.test(kind) || isStacked || list.some((s) => s.kind === 'bar' || s.kind === 'area');
      const dom = resolveYDomain(list.length ? list : vis, yDomIdx, cfg, {
        stacked: isStacked,
        stackMode: spec.stackMode,
        includeZero,
        defaultAxisId: dy
      });
      ySc.set(id, createScale(cfg?.scale, dom, [100, 0]));
      const expY = resolveAxisTicks(cfg?.ticks);
      const yFn = cfg?.scale === 'log' ? logTicks : niceTicks;
      yt.set(id, expY ? expY.map((t) => t.value) : yFn(dom[0], dom[1], cfg?.tickCount || 5));
    }

    if (band) {
      const step = Math.max(1, Math.ceil(xv.length / Math.max(2, Math.floor(widthPx / 72))));
      for (let i = 0; i < xv.length; i += step) xt.push([xc[i], xv[i]]);
    } else if (xSc) {
      const [d0, d1] = xSc.domain;
      const raw =
        xType === 'log'
          ? logTicks(d0, d1, xa?.tickCount ?? 6)
          : (xType === 'time' ? timeTicks : niceTicks)(d0, d1, xa?.tickCount, widthPx);
      for (const v of raw) xt.push([xSc(v), xType === 'time' ? new Date(v) : v]);
    }

    const stacked = isStacked
      ? stackSeries({ x: xv, series: vis.map((s) => ({ ...s, y: xi.map((i) => s.y[i]) })) }, spec.stackMode)
      : [];

    for (const z of spec.zones ?? []) {
      const isX = z.axis === 'x';
      const sc = isX ? xSc : yAt(z.yAxisId);
      const a = sc ? sc(z.from) : 0;
      const b = sc ? sc(z.to) : 0;
      if (!Number.isFinite(a + b)) continue;
      const lo = Math.min(a, b);
      const sz = Math.abs(b - a);
      zs.push([
        isX ? lo : 0,
        isX ? 0 : lo,
        isX ? sz : 100,
        isX ? 100 : sz,
        safeColor(z.color, STATUS_COLORS.good),
        z.opacity ?? 0.1,
        z.label
      ]);
    }

    sd = vis.map((s, idx) => {
      const eff: RenderKind = kind === 'combo' ? (s.kind ?? 'line') : kind === 'sparkline' ? 'line' : kind;
      if (eff === 'bar') bi.push(idx);
      const sc = yAt(s.yAxisId);
      const mapY = (arr: ReadonlyArray<number | null | undefined>): Array<number | null> =>
        xi.map((i) => {
          const v = arr[i];
          const y = isFin(v) ? sc(v) : NaN;
          return Number.isFinite(y) ? y : null;
        });
      const rawZ = sc(0);
      const st = stacked[idx];
      return {
        s,
        eff,
        c: seriesColor(idx, s.color ?? (vis.length === 1 ? spec.baseColor : undefined)),
        ys: mapY(s.y),
        z: Number.isFinite(rawZ) ? clamp(rawZ, 0, 100) : 100,
        y0: st ? st.y0.map(sc) : undefined,
        y1: st ? st.y1.map(sc) : undefined,
        cy: s.comparison ? mapY(s.comparison) : undefined
      };
    });

    const k = Math.max(1, bi.length);
    if (band) {
      bw = Math.max(0.5, band.bandwidth / k);
    } else {
      let step = 100 / Math.max(1, xc.length);
      for (let i = 1; i < xc.length; i++) {
        const d = Math.abs(xc[i] - xc[i - 1]);
        if (d > 0 && d < step) step = d;
      }
      bw = Math.max(0.5, (step * 0.72) / k);
    }

    const inV = (spec.annotations ?? []).filter((a) => {
      if (a.kind !== 'vertical') return false;
      const x = xOf(a.x);
      return x >= 0 && x <= 100;
    });
    vl = assignAnnotationLanes(inV, (v) => (xOf(v) / 100) * widthPx, widthPx);
    for (const v of vl) v.color = safeColor(v.color, STATUS_COLORS.unknown);
  }

  return { empty, xSc, xi, xc, xn, xb, yt, xt, dy, vis, sd, bi, bw, zs, vl, xOf, yAt };
}
