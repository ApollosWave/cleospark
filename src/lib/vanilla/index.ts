import { createSyncGroup } from '../core/sync.js';
import type { ChartHandle, ChartSpec, SyncGroup, SyncGroupOptions } from '../core/types.js';
import { mountScatter, type MountScatterOptions, type ScatterHandle } from '../scatter/mount.js';
import { createChartController } from './controller.js';
import { mountRangeSlider, type MountRangeSliderOptions, type RangeSliderHandle } from './range-slider.js';

export { createSyncGroup, mountRangeSlider, mountScatter };
export type {
  MountRangeSliderOptions,
  MountScatterOptions,
  RangeSliderHandle,
  ScatterHandle,
  SyncGroup,
  SyncGroupOptions
};

export function mountChart(el: HTMLElement, spec: ChartSpec): ChartHandle {
  return createChartController(el, spec);
}
