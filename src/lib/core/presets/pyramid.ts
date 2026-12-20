import { niceTicks } from '../ticks.js';

export type PyramidMode = 'overlay' | 'stacked';

export interface PopulationRecord {
  year: number;
  age: number;
  groupA: number;
  groupB: number;
}

export interface PopulationTooltipContext {
  year: number;
  age: number;
  ageEnd: number;
  isMaxAge: boolean;
  birthYear: number;
  groupA: number;
  groupB: number;
  total: number;
  shareA: number;
  shareB: number;
}

export interface PyramidXDomain {
  x0: number;
  x1: number;
}

export interface CohortPair {
  a: number;
  b: number;
}

export interface CohortShares {
  total: number;
  shareA: number;
  shareB: number;
}

export interface PyramidYearTotals extends CohortShares {
  totalA: number;
  totalB: number;
}

export interface PyramidModel {
  mode: PyramidMode;
  years: number[];
  ages: number[];
  minAge: number;
  maxAge: number;
  step: number;
  birthYears: number[];
  birthKey: string;
  byYearBirth: Record<number, Record<number, CohortPair>>;
  totalsByYear: Record<number, PyramidYearTotals>;
  yTicks: number[];
  yMax: number;
}

export interface VisibleCohort {
  birthYear: number;
  age: number;
  leftPct: number;
  hAPct: number;
  hBPct: number;
  bottomBPct: number;
  exactA: number;
  exactB: number;
  inActiveYear: boolean;
}

export interface AgeSlotView {
  age: number;
  leftPct: number;
  widthPct: number;
  isLast: boolean;
}

const cleanPos = (v: number): number => (Number.isFinite(v) && v > 0 ? v : 0);

export function computeCohortShares(a: number, b: number): CohortShares {
  const ca = cleanPos(a);
  const cb = cleanPos(b);
  const total = ca + cb;
  if (total <= 0) return { total: 0, shareA: 0, shareB: 0 };
  return { total, shareA: (ca * 100) / total, shareB: (cb * 100) / total };
}

export function buildPyramidModel(
  rawRecords: ReadonlyArray<PopulationRecord>,
  rawStep = 5,
  mode: PyramidMode = 'overlay'
): PyramidModel {
  const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : 5;
  const yearSeen: Record<number, true> = Object.create(null);
  const birthSeen: Record<number, true> = Object.create(null);
  const byYearBirth: Record<number, Record<number, CohortPair>> = Object.create(null);
  const totalsRaw: Record<number, CohortPair> = Object.create(null);

  let minAge = Number.POSITIVE_INFINITY;
  let maxAge = Number.NEGATIVE_INFINITY;
  let rawMax = 0;

  for (const rec of rawRecords) {
    if (!Number.isFinite(rec.year) || !Number.isFinite(rec.age)) continue;
    const a = cleanPos(rec.groupA);
    const b = cleanPos(rec.groupB);
    const birthYear = rec.year - rec.age;

    yearSeen[rec.year] = true;
    birthSeen[birthYear] = true;
    if (rec.age < minAge) minAge = rec.age;
    if (rec.age > maxAge) maxAge = rec.age;

    let yearMap = byYearBirth[rec.year];
    if (!yearMap) {
      yearMap = Object.create(null);
      byYearBirth[rec.year] = yearMap;
    }
    const prev = yearMap[birthYear];
    const next = prev ? { a: prev.a + a, b: prev.b + b } : { a, b };
    yearMap[birthYear] = next;
    const peak = mode === 'stacked' ? next.a + next.b : Math.max(next.a, next.b);
    if (peak > rawMax) rawMax = peak;

    const yTot = totalsRaw[rec.year];
    totalsRaw[rec.year] = yTot ? { a: yTot.a + a, b: yTot.b + b } : { a, b };
  }

  const years = Object.keys(yearSeen)
    .map(Number)
    .sort((a, b) => a - b);
  const totalsByYear: Record<number, PyramidYearTotals> = Object.create(null);
  for (const yr of years) {
    const pair = totalsRaw[yr] ?? { a: 0, b: 0 };
    totalsByYear[yr] = { totalA: pair.a, totalB: pair.b, ...computeCohortShares(pair.a, pair.b) };
  }

  if (years.length === 0) {
    return {
      mode,
      years: [],
      ages: [],
      minAge: 0,
      maxAge: 0,
      step,
      birthYears: [],
      birthKey: '',
      byYearBirth,
      totalsByYear,
      yTicks: [],
      yMax: 1
    };
  }

  const ages: number[] = [];
  for (let age = maxAge; age >= minAge - 1e-9; age -= step) {
    ages.push(Math.round(age * 1e6) / 1e6);
  }

  const birthYears = Object.keys(birthSeen)
    .map(Number)
    .sort((a, b) => a - b);
  const rawTicks = rawMax > 0 ? niceTicks(0, rawMax, 5) : [0, 1];
  const tickStep = rawTicks.length >= 2 ? rawTicks[1] - rawTicks[0] : rawMax || 1;
  const yTicks = rawTicks.slice();
  while (yTicks.length > 0 && yTicks[yTicks.length - 1] < rawMax - 1e-9) {
    yTicks.push(Math.round((yTicks[yTicks.length - 1] + tickStep) * 1e6) / 1e6);
  }
  const yMax = yTicks[yTicks.length - 1] || rawMax || 1;

  return {
    mode,
    years,
    ages,
    minAge,
    maxAge,
    step,
    birthYears,
    birthKey: birthYears.join(','),
    byYearBirth,
    totalsByYear,
    yTicks,
    yMax
  };
}

export function resolvePyramidYear(
  years: ReadonlyArray<number>,
  selected: number | undefined,
  init: number | undefined
): number {
  if (years.length === 0) return 0;
  if (selected !== undefined && years.includes(selected)) return selected;
  if (init !== undefined && years.includes(init)) return init;
  return years[years.length - 1];
}

export function computePyramidXDomain(year: number, minAge: number, maxAge: number, step: number): PyramidXDomain {
  const half = step / 2;
  return { x0: year - maxAge - half, x1: year - minAge + half };
}

export function computePyramidHeights(m: PyramidModel, year: number): number[] {
  const yearMap = m.byYearBirth[year];
  const out = new Array<number>(m.birthYears.length * 2);
  for (let i = 0; i < m.birthYears.length; i++) {
    const pair = yearMap?.[m.birthYears[i]];
    out[i * 2] = pair ? pair.a : 0;
    out[i * 2 + 1] = pair ? pair.b : 0;
  }
  return out;
}

export function computeVisibleCohorts(
  m: PyramidModel,
  activeYear: number,
  cur: PyramidXDomain,
  tgt: PyramidXDomain,
  currentHeights: ReadonlyArray<number>
): VisibleCohort[] {
  if (m.years.length === 0) return [];
  const spanX = cur.x1 - cur.x0 || 1;
  const animating = Math.abs(cur.x0 - tgt.x0) > 1e-4 || Math.abs(cur.x1 - tgt.x1) > 1e-4;
  const pad = animating ? m.step : 0;
  const minX = Math.min(cur.x0, tgt.x0) - pad;
  const maxX = Math.max(cur.x1, tgt.x1) + pad;
  const yearMap = m.byYearBirth[activeYear];
  const half = m.step / 2;
  const list: VisibleCohort[] = [];

  for (let i = 0; i < m.birthYears.length; i++) {
    const birthYear = m.birthYears[i];
    if (birthYear < minX || birthYear > maxX) continue;
    const animA = currentHeights[i * 2] ?? 0;
    const animB = currentHeights[i * 2 + 1] ?? 0;
    const pair = yearMap?.[birthYear];
    const age = activeYear - birthYear;
    const hAPct = Math.max(0, Math.min(100, (animA / m.yMax) * 100));
    const rawBPct = Math.max(0, Math.min(100, (animB / m.yMax) * 100));
    const bottomBPct = m.mode === 'stacked' ? hAPct : 0;
    const hBPct = m.mode === 'stacked' ? Math.min(rawBPct, Math.max(0, 100 - hAPct)) : rawBPct;
    list.push({
      birthYear,
      age,
      leftPct: ((birthYear - half - cur.x0) / spanX) * 100,
      hAPct,
      hBPct,
      bottomBPct,
      exactA: pair ? pair.a : 0,
      exactB: pair ? pair.b : 0,
      inActiveYear: age >= m.minAge && age <= m.maxAge
    });
  }
  return list;
}

export function computePyramidTooltip(
  m: PyramidModel,
  activeYear: number,
  birthYear: number | null
): PopulationTooltipContext | null {
  if (birthYear === null || m.years.length === 0) return null;
  const age = activeYear - birthYear;
  const pair = m.byYearBirth[activeYear]?.[birthYear];
  const groupA = pair ? pair.a : 0;
  const groupB = pair ? pair.b : 0;
  return {
    year: activeYear,
    age,
    ageEnd: age + m.step - 1,
    isMaxAge: age >= m.maxAge,
    birthYear,
    groupA,
    groupB,
    ...computeCohortShares(groupA, groupB)
  };
}

export function computeAgeSlots(ages: ReadonlyArray<number>): AgeSlotView[] {
  const n = Math.max(1, ages.length);
  return ages.map((age, idx) => ({
    age,
    leftPct: (idx / n) * 100,
    widthPct: 100 / n,
    isLast: idx === ages.length - 1
  }));
}

export function computeYTickViews(
  m: PyramidModel,
  formatValue: (v: number) => string
): Array<{ tick: number; bottomPct: number; label: string }> {
  return m.yTicks
    .filter((t) => t > 0)
    .map((tick) => ({ tick, bottomPct: (tick / m.yMax) * 100, label: formatValue(tick) }));
}

export function resolvePyramidFrame(
  m: PyramidModel,
  selected: number | undefined,
  init: number | undefined
): {
  activeYear: number;
  activeYearIndex: number;
  targetXDomain: PyramidXDomain;
  targetHeights: number[];
} {
  const activeYear = resolvePyramidYear(m.years, selected, init);
  return {
    activeYear,
    activeYearIndex: m.years.indexOf(activeYear),
    targetXDomain: computePyramidXDomain(activeYear, m.minAge, m.maxAge, m.step),
    targetHeights: computePyramidHeights(m, activeYear)
  };
}

export const defaultFormatAge = (age: number, isZero: boolean): string => (isZero ? `${age} yrs old` : String(age));

export function resolveStepKeyIndex(key: string, activeIndex: number, count: number): number | null {
  if (key === 'ArrowLeft') return activeIndex - 1;
  if (key === 'ArrowRight') return activeIndex + 1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

export function formatPyramidLabels(
  m: PyramidModel,
  t: { age: number; ageEnd?: number; isMaxAge?: boolean; birthYear: number },
  formatAge?: (age: number, isZero: boolean) => string,
  formatCohort?: (birth: number) => string
): { ageLabel: string; cohortLabel: string } {
  const ageLabel = formatAge
    ? formatAge(t.age, t.age === m.minAge)
    : t.ageEnd === undefined
      ? `Age ${t.age}`
      : t.isMaxAge
        ? `Age ${t.age}+`
        : m.step === 1
          ? `Age ${t.age}`
          : `Age ${t.age}–${t.ageEnd}`;
  const cohortLabel = formatCohort
    ? formatCohort(t.birthYear)
    : formatAge
      ? `Cohort ${t.birthYear}`
      : `Born ${t.birthYear}`;
  return { ageLabel, cohortLabel };
}
