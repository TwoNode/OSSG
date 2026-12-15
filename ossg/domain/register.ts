/** The register as the Register screen receives it. */
import type { Tolerance } from "./matching";
import type { OssgSeriesName } from "./numbering";

export type SeriesSummary = {
  series: OssgSeriesName;
  /** The number the next new pillar gets. */
  next: string;
  issued: number;
  /** Freed numbers waiting to be used again. */
  waiting: number;
};

export type ClosePair = { first: string; second: string };

export type RegisterSummary = {
  /** Null until the areas are loaded. */
  state: string | null;
  series: SeriesSummary[];
  planNumbers: number;
  tolerance: Tolerance;
  close: ClosePair[];
};

export type PillarRow = {
  id: string;
  label: string;
  series: OssgSeriesName;
  crs: string;
  easting: number;
  northing: number;
  free: boolean;
  plans: number;
};

export type PlanNumberRow = {
  id: string;
  number: string;
  series: OssgSeriesName;
  createdAt: Date | string;
};

export type RegisterPage<T> = {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
};
