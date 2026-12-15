/**
 * The Clearance and Charting scale of fees: how an area is rounded, which band it
 * falls in, and how the table continues past its last row. Pure, so the server,
 * the settings screen and the tests share one definition.
 */
export type FeeBand = {
  from: number;
  to: number;
  clearance: number;
  charting: number;
};

export type FeeSchedule = {
  bands: FeeBand[];
  /** Past the last band, each further `size` square metres adds these amounts. */
  step: { size: number; clearance: number; charting: number };
};

/** Three decimals first, so arithmetic noise cannot lift a plan into the next band; then up to a whole square metre. */
export function billableArea(areaSqm: number): number {
  if (!Number.isFinite(areaSqm) || areaSqm <= 0) {
    throw new RangeError("Area must be greater than zero");
  }
  return Math.ceil(Math.round(areaSqm * 1000) / 1000);
}

export function feeForArea(
  schedule: FeeSchedule,
  areaSqm: number
): { area: number; clearance: number; charting: number; total: number } {
  const area = billableArea(areaSqm);
  if (area < 1) throw new RangeError("Area must be greater than zero");
  const last = schedule.bands[schedule.bands.length - 1];
  let clearance: number;
  let charting: number;
  if (area > last.to) {
    const steps = Math.ceil((area - last.to) / schedule.step.size);
    clearance = last.clearance + steps * schedule.step.clearance;
    charting = last.charting + steps * schedule.step.charting;
  } else {
    const band = schedule.bands.find((b) => area >= b.from && area <= b.to);
    if (!band) throw new RangeError(`No fee band covers ${area} sqm`);
    ({ clearance, charting } = band);
  }
  return { area, clearance, charting, total: clearance + charting };
}

/** Bands must start at 1 and follow each other with no gap or overlap. Returns what is wrong, or null. */
export function findBandProblem(bands: FeeBand[]): string | null {
  if (bands.length === 0) return "Add at least one band";
  let expected = 1;
  for (const [i, band] of bands.entries()) {
    if (band.from !== expected) {
      return `Row ${i + 1} must start at ${expected} sqm`;
    }
    if (band.to < band.from) return `Row ${i + 1} ends before it starts`;
    expected = band.to + 1;
  }
  return null;
}

/**
 * Reads the Office's CSV: a header line, then `from-to,clearance,charting`.
 * Thousands separators inside quotes are accepted.
 */
export function parseFeeCsv(csv: string): FeeBand[] {
  const lines = csv
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.replace(/,/g, "") !== "");

  const rows = /^\d/.test(lines[0] ?? "") ? lines : lines.slice(1);

  return rows.map((line, i) => {
    const cells = (line.match(/("[^"]*"|[^,]*)(,|$)/g) ?? [])
      .map((cell) => cell.replace(/,$/, "").replace(/"/g, "").trim())
      .filter((cell) => cell !== "");
    const range = cells[0]?.replace(/[,\s]/g, "").match(/^(\d+)[-–](\d+)$/);
    const amount = (value: string | undefined) => {
      const digits = (value ?? "").replace(/[,\s₦]/g, "");
      return /^\d+$/.test(digits) ? Number(digits) : NaN;
    };
    const clearance = amount(cells[1]);
    const charting = amount(cells[2]);
    if (cells.length !== 3 || !range || isNaN(clearance) || isNaN(charting)) {
      throw new RangeError(
        `Line ${i + 2} is not "from-to, clearance fee, charting fee": ${line}`
      );
    }
    return {
      from: Number(range[1]),
      to: Number(range[2]),
      clearance,
      charting,
    };
  });
}
