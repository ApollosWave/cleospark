import { safeColor } from '../escape.js';
import { deltaPct, formatDelta } from '../format.js';
import { isFin } from '../num.js';
import { SERIES_COLORS } from '../palette.js';
import type { ColorMode, ColumnarData, SeriesSpec, ThresholdSpec } from '../types.js';
import type { BarHtmlMode } from './bar.js';
import { PYRAMID_SINGLE_FALLBACK, resolveBarFill } from './bar.js';

export type HtmlBarSegment = { id: string; pct: number; fill: string };
export type PyramidItem = { key: string; label: string; value: number; color: string; heightPct: number };

export interface HtmlBarRow {
  i: number;
  label: string;
  val: number;
  prev: number | null;
  valPct: number;
  prevPct: number;
  dPct: number | null;
  deltaClass: 'cs-delta-flat' | 'cs-delta-up' | 'cs-delta-down';
  deltaText: string;
  fill: string;
  rowSum: number;
  barPct: number;
  segs: HtmlBarSegment[];
}

export interface ComputeHtmlBarRowsInput {
  mode: Exclude<BarHtmlMode, 'pyramid'>;
  data: ColumnarData;
  visibleSeries: ReadonlyArray<SeriesSpec>;
  stackMode: 'normal' | 'percent';
  colorMode: ColorMode;
  thresholds: ReadonlyArray<ThresholdSpec>;
  safeBase: string;
  deltaDecimals: number;
  rowLabel: (index: number) => string;
}

type NormSeries = { spec: SeriesSpec; index: number; y: Array<number | null>; comp: Array<number | null> | null };

function normalizeHtmlSeries(series: ReadonlyArray<SeriesSpec>, len: number): NormSeries[] {
  return series.map((spec, index) => ({
    spec,
    index,
    y: Array.from({ length: len }, (_, i) => (isFin(spec.y[i]) ? (spec.y[i] as number) : null)),
    comp: spec.comparison
      ? Array.from({ length: len }, (_, i) => (isFin(spec.comparison![i]) ? (spec.comparison![i] as number) : null))
      : null
  }));
}

function computeMaxHtmlVal(norm: ReadonlyArray<NormSeries>, mode: BarHtmlMode, len: number): number {
  let max = 0;
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (const s of norm) {
      const v = s.y[i];
      if (v !== null && v > 0) {
        if (mode === 'horizontal' && norm.length > 1) sum += v;
        else if (v > max) max = v;
      }
      const c = s.comp?.[i] ?? null;
      if (mode === 'paired-comparison' && c !== null && c > max) max = c;
    }
    if (sum > max) max = sum;
  }
  return max || 1;
}

export function computeHtmlBarRows(input: ComputeHtmlBarRowsInput): HtmlBarRow[] {
  const { mode, data, visibleSeries, stackMode, colorMode, thresholds, safeBase, deltaDecimals, rowLabel } = input;
  const norm = normalizeHtmlSeries(visibleSeries, data.x.length);
  const maxVal = computeMaxHtmlVal(norm, mode, data.x.length);
  const [primary, secondary] = norm;
  return data.x.map((_, i) => {
    const val = primary?.y[i] ?? 0;
    const prev = primary?.comp?.[i] ?? secondary?.y[i] ?? null;
    const dPct = deltaPct(val, prev);
    const rowSum = norm.reduce((acc, s) => acc + (s.y[i] !== null && s.y[i]! > 0 ? s.y[i]! : 0), 0);
    const pctDenom = stackMode === 'percent' && norm.length > 1 ? rowSum || 1 : maxVal;
    const segs = norm.map((s) => {
      const num = s.y[i] !== null && s.y[i]! > 0 ? s.y[i]! : 0;
      return {
        id: s.spec.id,
        pct: (num / (rowSum || 1)) * 100,
        fill: resolveBarFill(num, i > 0 ? s.y[i - 1] : null, s.spec, s.index, colorMode, thresholds)
      };
    });
    const prevForFill = mode === 'paired-comparison' ? prev : i > 0 ? (primary?.y[i - 1] ?? null) : null;
    return {
      i,
      label: rowLabel(i),
      val,
      prev,
      valPct: (Math.max(0, val) / maxVal) * 100,
      prevPct: prev !== null ? (Math.max(0, prev) / maxVal) * 100 : 0,
      dPct,
      deltaClass: dPct === null || dPct === 0 ? 'cs-delta-flat' : dPct > 0 ? 'cs-delta-up' : 'cs-delta-down',
      deltaText: formatDelta(dPct, deltaDecimals),
      fill: primary ? resolveBarFill(val, prevForFill, primary.spec, 0, colorMode, thresholds) : safeBase,
      rowSum,
      barPct: (rowSum / pctDenom) * 100,
      segs
    };
  });
}

export function computePyramidItems(data: ColumnarData, visibleSeries: ReadonlyArray<SeriesSpec>): PyramidItem[] {
  if (!visibleSeries[0]) return [];
  const norm = normalizeHtmlSeries(visibleSeries, data.x.length);
  const maxVal = computeMaxHtmlVal(norm, 'pyramid', data.x.length);
  if (norm.length > 1) {
    return norm.map((s) => {
      const val = Math.max(0, s.y[0] ?? 0);
      return {
        key: s.spec.id,
        label: s.spec.label ?? s.spec.id,
        value: val,
        color: safeColor(s.spec.color, s.index % 2 === 0 ? SERIES_COLORS[0] : SERIES_COLORS[5]),
        heightPct: (val / maxVal) * 100
      };
    });
  }
  const singleColor = safeColor(norm[0].spec.color, PYRAMID_SINGLE_FALLBACK);
  return data.x.map((lbl, i) => {
    const val = Math.max(0, norm[0].y[i] ?? 0);
    return {
      key: `${String(lbl)}:${i}`,
      label: String(lbl),
      value: val,
      color: singleColor,
      heightPct: (val / maxVal) * 100
    };
  });
}
