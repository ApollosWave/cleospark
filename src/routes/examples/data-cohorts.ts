import type { CohortRecord as PopulationRecord } from '$lib/svelte/charts/CohortPyramid.svelte';

const SAAS_YEARS = Array.from({ length: 9 }, (_, i) => 2020 + i);
const SAAS_TENURES = Array.from({ length: 9 }, (_, i) => i);

export const saasVintageRecords: ReadonlyArray<PopulationRecord> = SAAS_YEARS.flatMap((year) =>
  SAAS_TENURES.map((age) => {
    const vintage = year - age;
    const growth = 0.55 + Math.max(0, vintage - 2012) * 0.085;
    const wave = Math.exp(-Math.pow((vintage - 2023) / 2.2, 2)) * 0.35;
    const scale = growth + wave;
    const selfServe = Math.round((135_000 * scale * Math.pow(0.87, age)) / 1000) * 1000;
    const expansion = (1 + age * 0.24) * Math.pow(0.95, Math.max(0, age - 4));
    const enterprise = Math.round((78_000 * scale * expansion) / 1000) * 1000;
    return { year, age, groupA: selfServe, groupB: enterprise };
  })
);

const ECOM_YEARS = Array.from({ length: 10 }, (_, i) => 2018 + i);
const ECOM_TENURES = Array.from({ length: 8 }, (_, i) => i);

export const ecommerceBuyerRecords: ReadonlyArray<PopulationRecord> = ECOM_YEARS.flatMap((year) =>
  ECOM_TENURES.map((age) => {
    const acqYear = year - age;
    const base = 11_500 + Math.max(0, acqYear - 2011) * 1_450;
    const surge2021 = Math.exp(-Math.pow((acqYear - 2021) / 1.15, 2)) * 22_000;
    const retention = age === 0 ? 1 : 0.42 + 0.38 * Math.exp(-age * 0.36);
    const total = (base + surge2021) * retention;
    const mobileShare = Math.min(0.76, Math.max(0.32, 0.34 + (acqYear - 2011) * 0.026));
    const mobile = Math.round((total * mobileShare) / 100) * 100;
    const desktop = Math.round((total * (1 - mobileShare)) / 100) * 100;
    return { year, age, groupA: mobile, groupB: desktop };
  })
);
