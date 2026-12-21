import type { ChartHandle, ChartSpec } from '../core/types.js';
import { mountScatter, type MountScatterOptions, type ScatterHandle } from '../scatter/mount.js';
import { createChartController } from './controller.js';

export { mountScatter };
export type { MountScatterOptions, ScatterHandle };

export function mountChart(el: HTMLElement, spec: ChartSpec): ChartHandle {
  return createChartController(el, spec);
}
