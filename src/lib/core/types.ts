export type XDatum = number | Date | string;

export type ScaleType = 'linear' | 'log' | 'time' | 'band';

export type CurveType = 'linear' | 'monotone' | 'step-before' | 'step-after';

export type SeriesKind = 'line' | 'area' | 'bar';

export type ColorMode = 'series' | 'threshold';

export type ShowPointsMode = 'auto' | 'always' | 'never';

export type HoverMode = 'slice' | 'point';

export type ThresholdDirection = 'above' | 'below';

export type ZoomRange = readonly [number, number];

export interface ColumnarData {
  x: ReadonlyArray<XDatum>;
  series: ReadonlyArray<SeriesSpec>;
}

export interface SeriesSpec {
  id: string;
  label?: string;
  y: ReadonlyArray<number | null | undefined>;
  yAxisId?: string;
  color?: string;
  kind?: SeriesKind;
  curve?: CurveType;
  connectNulls?: boolean;
  colorMode?: ColorMode;
  showPoints?: ShowPointsMode;
  visible?: boolean;
  dashed?: boolean;
  strokeWidth?: number;
  fillOpacity?: number;
  comparison?: ReadonlyArray<number | null | undefined>;
  comparisonLabel?: string;
  forecastFrom?: number;
  bandLower?: ReadonlyArray<number | null | undefined>;
  bandUpper?: ReadonlyArray<number | null | undefined>;
  bandOpacity?: number;
  bandLabel?: string;
}

export interface AxisTickSpec {
  value: number;
  label?: string;
  color?: string;
}

export interface AxisConfig {
  id?: string;
  label?: string;
  scale?: ScaleType;
  min?: number;
  max?: number;
  softMin?: number;
  softMax?: number;
  tickCount?: number;
  ticks?: ReadonlyArray<number | AxisTickSpec>;
  tickMarks?: boolean;
  grid?: boolean;
  position?: 'left' | 'right' | 'bottom' | 'top';
  timeZone?: string;
  locale?: string;
  tickAngle?: number;
  showAllTicks?: boolean;
  tickPrefix?: (value: XDatum, index: number) => string;
  format?: (value: XDatum) => string;
}

export interface ThresholdSpec {
  value: number;
  axis?: 'x' | 'y';
  yAxisId?: string;
  direction?: ThresholdDirection;
  color?: string;
  label?: string;
  style?: 'dashed' | 'solid' | 'none';
  classifyBand?: (value: number, prev: number | null, series: SeriesSpec) => string;
}

export interface ZoneSpec {
  from: number;
  to: number;
  axis?: 'x' | 'y';
  yAxisId?: string;
  color?: string;
  label?: string;
  opacity?: number;
}

export interface HorizontalAnnotation {
  kind: 'horizontal';
  value: number;
  yAxisId?: string;
  label?: string;
  color?: string;
  style?: 'dashed' | 'solid';
}

export interface VerticalAnnotation {
  kind: 'vertical';
  x: XDatum;
  label?: string;
  color?: string;
  style?: 'dashed' | 'solid';
}

export interface BandAnnotation {
  kind: 'band';
  from: number;
  to: number;
  yAxisId?: string;
  label?: string;
  color?: string;
  opacity?: number;
}

export interface SlopedAnnotation {
  kind: 'sloped';
  x1: XDatum;
  y1: number;
  x2: XDatum;
  y2: number;
  yAxisId?: string;
  label?: string;
  color?: string;
  style?: 'dashed' | 'solid';
}

export type AnnotationSpec = HorizontalAnnotation | VerticalAnnotation | BandAnnotation | SlopedAnnotation;

export type FormatPreset =
  | { kind: 'number'; decimals?: number; locale?: string }
  | { kind: 'compact'; decimals?: number; locale?: string }
  | { kind: 'currency'; currency: string; minorUnits?: boolean; decimals?: number; locale?: string }
  | { kind: 'percent'; decimals?: number; locale?: string }
  | { kind: 'fx'; decimals?: number; locale?: string }
  | { kind: 'duration-s'; decimals?: number }
  | { kind: 'duration-ms'; decimals?: number };

export interface PointContext {
  mode: 'point';
  x: XDatum;
  y: number;
  series: SeriesSpec;
  pointIndex: number;
  color?: string;
  comparison?: number | null;
  deltaPct?: number | null;
}

export interface SliceItem {
  series: SeriesSpec;
  y: number;
  pointIndex: number;
  color?: string;
  comparison?: number | null;
  deltaPct?: number | null;
}

export interface SliceContext {
  mode: 'slice';
  x: XDatum;
  pointIndex: number;
  items: ReadonlyArray<SliceItem>;
  missing: ReadonlyArray<string>;
}

export type TooltipContext = PointContext | SliceContext;

export interface SyncState {
  x: XDatum | null;
  sourceId: string | null;
  zoomRange: ZoomRange | null;
}

export interface SyncGroupOptions {
  syncZoom?: boolean;
  syncTooltips?: boolean;
  tolerance?: number;
}

export interface SyncGroup {
  readonly syncZoom: boolean;
  readonly syncTooltips: boolean;
  readonly tolerance: number | undefined;
  getState(): SyncState;
  setCursor(x: XDatum | null, sourceId: string): void;
  setZoom(range: ZoomRange | null, sourceId: string): void;
  subscribe(listener: (state: SyncState) => void): () => void;
}

export interface SummaryStats {
  latest: number | null;
  min: number | null;
  max: number | null;
  mean: number | null;
  count: number;
}

export interface HistogramBin {
  from: number;
  to: number;
  count: number;
}

export interface DistributionSegment {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface CohortRow {
  label: string;
  size: number;
  values: ReadonlyArray<number | null>;
}

export interface SankeyNodeInput {
  id: string;
  label?: string;
  color?: string;
  column?: number;
}

export interface SankeyLinkInput {
  source: string;
  target: string;
  value: number;
  color?: string;
}

export interface SankeyData {
  nodes: ReadonlyArray<SankeyNodeInput>;
  links: ReadonlyArray<SankeyLinkInput>;
}

export interface ChartPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface StaticChartSpec {
  id?: string;
  title?: string;
  ariaLabel?: string;
  kind?: 'line' | 'area' | 'stacked-area' | 'diverging-area' | 'bar' | 'combo' | 'scatter' | 'sparkline';
  data: ColumnarData;
  xAxis?: AxisConfig;
  yAxis?: AxisConfig;
  yAxes?: Record<string, AxisConfig>;
  thresholds?: ReadonlyArray<ThresholdSpec>;
  zones?: ReadonlyArray<ZoneSpec>;
  annotations?: ReadonlyArray<AnnotationSpec>;
  connectNulls?: boolean;
  showPoints?: ShowPointsMode;
  zoomRange?: ZoomRange | null;
  stacked?: boolean;
  stackMode?: 'normal' | 'percent';
  height?: number;
  padding?: Partial<ChartPadding>;
  timeZone?: string;
  locale?: string;
  formatX?: (value: XDatum) => string;
  formatY?: (value: number) => string;
  baseColor?: string;
  emptyText?: string;
  theme?: 'light' | 'dark';
}

export interface InteractiveChartSpec extends StaticChartSpec {
  hoverMode?: HoverMode;
  autoScaleY?: boolean;
  followLive?: boolean;
  zoomable?: boolean;
  showReadout?: boolean;
  formatTooltipValue?: (value: number, series: SeriesSpec) => string;
  sync?: SyncGroup;
  tooltip?: (ctx: TooltipContext) => string | Node;
  onZoomChange?: (range: ZoomRange | null) => void;
  onHover?: (ctx: TooltipContext | null) => void;
}

export type ChartSpec = InteractiveChartSpec;

export interface ChartHandle {
  update(next: ChartSpec): void;
  destroy(): void;
  resetZoom(): void;
  setHover(x: XDatum | null): void;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}
