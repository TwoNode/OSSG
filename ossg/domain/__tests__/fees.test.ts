import { describe, expect, it } from "vitest";
import {
  billableArea,
  feeForArea,
  findBandProblem,
  parseFeeCsv,
} from "../fees";
import { OSSG_SETTINGS } from "../settings";

const schedule = OSSG_SETTINGS["clearance.fees"].initial;

describe("billable area", () => {
  it("rounds up to a whole square metre", () => {
    expect(billableArea(1099.001)).toBe(1100);
    expect(billableArea(500)).toBe(500);
  });

  it("ignores noise below a thousandth", () => {
    expect(billableArea(1099.0004)).toBe(1099);
  });

  it.each([0, -1, NaN, Infinity])("refuses %s", (area) => {
    expect(() => billableArea(area)).toThrow(RangeError);
  });
});

describe("fee for an area", () => {
  it.each([
    [1, 100_000, 30_000],
    [1099, 100_000, 30_000],
    [1100, 200_000, 60_000],
    [3099, 300_000, 90_000],
    [10_099, 1_000_000, 300_000],
    // Past the last row each further block adds the step.
    [10_100, 1_100_000, 330_000],
    [11_099, 1_100_000, 330_000],
    [11_100, 1_200_000, 360_000],
  ])("%s sqm", (area, clearance, charting) => {
    expect(feeForArea(schedule, area)).toMatchObject({
      clearance,
      charting,
      total: clearance + charting,
    });
  });
});

describe("fee table checks", () => {
  const band = (from: number, to: number) => ({
    from,
    to,
    clearance: 1,
    charting: 1,
  });

  it("accepts the starting table", () => {
    expect(findBandProblem(schedule.bands)).toBeFalsy();
  });

  it("refuses a gap, an overlap and an empty table", () => {
    expect(findBandProblem([band(1, 10), band(12, 20)])).toBeTruthy();
    expect(findBandProblem([band(1, 10), band(10, 20)])).toBeTruthy();
    expect(findBandProblem([])).toBeTruthy();
  });

  it("reads the Office's CSV, with or without a header", () => {
    const rows = [band(1, 1099), band(1100, 2099)].map((b) => ({
      ...b,
      clearance: 100_000,
      charting: 30_000,
    }));
    const body = '1-1099,"100,000","30,000"\n1100-2099,100000,30000\n';
    expect(parseFeeCsv(body)).toEqual(rows);
    expect(parseFeeCsv(`Area,Clearance,Charting\n${body}`)).toEqual(rows);
  });
});
