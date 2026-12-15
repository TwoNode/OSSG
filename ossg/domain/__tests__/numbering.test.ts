import { describe, expect, it } from "vitest";
import { pillarLabel, planNumberText, type PlanSegment } from "../numbering";

describe("pillarLabel", () => {
  it.each([
    [1, "PBSN0001"],
    [9999, "PBSN9999"],
    [10000, "PBSNA0001"],
    [9999 * 27, "PBSNZ9999"],
    [9999 * 27 + 1, "PBSNAA0001"],
    [9999 * 28 + 1, "PBSNAB0001"],
  ])("writes %i as %s", (counter, label) => {
    expect(pillarLabel("PBSN", counter)).toBe(label);
  });

  it("never writes two counters the same way", () => {
    const labels = new Set<string>();
    for (let n = 1; n <= 40_000; n++) labels.add(pillarLabel("PBRG", n));
    expect(labels.size).toBe(40_000);
  });
});

describe("planNumberText", () => {
  const segments: PlanSegment[] = [
    { type: "STATE", enabled: true },
    { type: "TEXT", value: "D/SN", enabled: true },
    { type: "AREA", enabled: true },
    { type: "SEQUENCE", enabled: true },
    { type: "OFFICER", label: "Block Number", enabled: true },
    { type: "OFFICER", label: "Plot Number", enabled: true },
    { type: "TEXT", value: "OFF", enabled: false },
  ];
  const parts = {
    state: "LA",
    area: "OJD",
    counter: 42,
    values: { "Block Number": " b ", "Plot Number": "12a" },
  };

  it("joins the parts that are on, in capitals", () => {
    expect(planNumberText(segments, parts)).toEqual({
      ok: true,
      number: "LA/D/SN/OJD/42/B/12A",
    });
  });

  it("says everything that is missing", () => {
    expect(
      planNumberText(segments, {
        ...parts,
        area: null,
        values: { "Block Number": "1/2" },
      })
    ).toEqual({
      ok: false,
      problems: [
        "The LGA or LCDA has no abbreviation.",
        "Block Number: use letters, digits, spaces and hyphens.",
        "Plot Number is missing.",
      ],
    });
  });
});
