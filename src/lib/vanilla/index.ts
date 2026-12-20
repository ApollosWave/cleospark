import type { ChartHandle, ChartSpec } from '../core/types.js';
import { createChartController } from './controller.js';

export function mountChart(el: HTMLElement, spec: ChartSpec): ChartHandle {
  return createChartController(el, spec);
}
