export type ParetoGoal = 'min' | 'max';

export interface ParetoOptions {
  xGoal?: ParetoGoal;
  yGoal?: ParetoGoal;
}

export type ScatterShape = 'circle' | 'diamond' | 'square';
export type ScatterZoneLabelPos = 'legend' | 'inside-top' | 'inside-top-right' | 'outside-top';

export interface ScatterPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  group?: string;
  family?: string;
  color?: string;
  radius?: number;
  shape?: ScatterShape;
  hollow?: boolean;
  excludeFromPareto?: boolean;
  pinLabel?: boolean;
}

export interface ScatterQuadrant {
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  color?: string;
  opacity?: number;
  label?: string;
  subtitle?: string;
  borderStyle?: 'none' | 'solid' | 'dashed';
  borderColor?: string;
  labelPosition?: ScatterZoneLabelPos;
}

export interface ScatterTrajectory {
  id?: string;
  label?: string;
  pointIds?: ReadonlyArray<string>;
  family?: string;
  color?: string;
  dashed?: boolean;
  strokeWidth?: number;
}

export interface ScatterLayoutOptions {
  xScale?: 'linear' | 'log';
  yScale?: 'linear' | 'log';
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  xTickCount?: number;
  yTickCount?: number;
  pareto?: boolean | (ParetoOptions & { label?: string; color?: string });
  quadrant?: ScatterQuadrant;
  zones?: ReadonlyArray<ScatterQuadrant>;
  trajectories?: ReadonlyArray<ScatterTrajectory>;
}

export type ScatterLabelPos = 'tl' | 'tr' | 'br' | 'bl' | 't' | 'b' | 'r' | 'l';

export interface PlottedScatterPoint {
  point: ScatterPoint;
  xPct: number;
  yPct: number;
  color: string;
  radius: number;
  shape: ScatterShape;
  hollow: boolean;
  isPareto: boolean;
  showDefaultLabel: boolean;
  labelPos: ScatterLabelPos;
}

export interface ScatterQuadrantBox {
  left: number;
  top: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
  label: string;
  subtitle: string;
  borderStyle: 'none' | 'solid' | 'dashed';
  borderColor: string;
  labelPosition: ScatterZoneLabelPos;
}

export interface PlottedScatterTrajectory {
  id: string;
  label: string;
  color: string;
  dashed: boolean;
  strokeWidth: number;
  points: PlottedScatterPoint[];
}

export interface ScatterGroupItem {
  name: string;
  color: string;
}

export interface ScatterLayout {
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  xTicks: Array<{ value: number; pct: number }>;
  yTicks: Array<{ value: number; pct: number }>;
  points: PlottedScatterPoint[];
  paretoIds: Set<string>;
  paretoPath: string;
  quadrant: ScatterQuadrantBox | null;
  zones: ScatterQuadrantBox[];
  trajectories: PlottedScatterTrajectory[];
  families: Record<string, { d: string; color: string; points: PlottedScatterPoint[] }>;
  groups: ScatterGroupItem[];
}
