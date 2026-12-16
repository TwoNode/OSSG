/**
 * How pillar and plan numbers are written (ossg/docs/platform.md "Numbering").
 * Counting and keeping numbers unique is the server's job (server/services/).
 */

export const OSSG_SERIES = ["CLEARANCE", "REGULARIZATION"] as const;
export type OssgSeriesName = (typeof OSSG_SERIES)[number];

export const SERIES_LABELS: Record<OssgSeriesName, string> = {
  CLEARANCE: "Clearance",
  REGULARIZATION: "Regularization",
};

/** Where each series' prefix and starting point sit in the "numbering.pillar" setting. */
export const PILLAR_SETTING_KEY = {
  CLEARANCE: "clearance",
  REGULARIZATION: "regularization",
} as const satisfies Record<OssgSeriesName, string>;

export type PlanFormatName =
  "clearancePlot" | "clearanceApartment" | "regularization";

export const SERIES_OF_FORMAT: Record<PlanFormatName, OssgSeriesName> = {
  clearancePlot: "CLEARANCE",
  clearanceApartment: "CLEARANCE",
  regularization: "REGULARIZATION",
};

const PILLARS_PER_BLOCK = 9999;

/** 0 is "", then A to Z, then AA, AB and so on. */
function blockLetters(block: number): string {
  let letters = "";
  for (let n = block; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

/**
 * The number written on a pillar: PBSN0001 to PBSN9999, then PBSNA0001 to
 * PBSNZ9999, then PBSNAA0001. `counter` starts at 1. Sort by the counter, never
 * by this text.
 */
export function pillarLabel(prefix: string, counter: number): string {
  const block = Math.floor((counter - 1) / PILLARS_PER_BLOCK);
  const within = ((counter - 1) % PILLARS_PER_BLOCK) + 1;
  return `${prefix}${blockLetters(block)}${String(within).padStart(4, "0")}`;
}

export type PlanSegment = {
  type: "STATE" | "TEXT" | "AREA" | "SEQUENCE" | "OFFICER";
  value?: string;
  label?: string;
  enabled: boolean;
};

export type PlanNumberParts = {
  state: string | null;
  area: string | null;
  counter: number;
  /** What the officer typed, by the label of the part that asks for it. */
  values: Record<string, string>;
};

const OFFICER_VALUE = /^[A-Z0-9][A-Z0-9 -]{0,19}$/;

/** The plan number a format gives, or everything that is stopping it. */
export function planNumberText(
  segments: PlanSegment[],
  parts: PlanNumberParts
): { ok: true; number: string } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const written = segments
    .filter((s) => s.enabled)
    .map((segment) => {
      switch (segment.type) {
        case "STATE":
          if (!parts.state) problems.push("The state has no abbreviation.");
          return parts.state ?? "";
        case "AREA":
          if (!parts.area) {
            problems.push("The LGA or LCDA has no abbreviation.");
          }
          return parts.area ?? "";
        case "SEQUENCE":
          return String(parts.counter);
        case "TEXT":
          return segment.value ?? "";
        case "OFFICER": {
          const label = segment.label ?? "";
          const value = (parts.values[label] ?? "").trim().toUpperCase();
          if (!value) problems.push(`${label} is missing.`);
          else if (!OFFICER_VALUE.test(value)) {
            problems.push(`${label}: use letters, digits, spaces and hyphens.`);
          }
          return value;
        }
      }
    });

  if (problems.length) return { ok: false, problems };
  return { ok: true, number: written.join("/").toUpperCase() };
}
