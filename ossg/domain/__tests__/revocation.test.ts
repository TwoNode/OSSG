import { describe, expect, it } from "vitest";
import { FLOWS, nextStage, returnTargets } from "../cases";
import { flagText, parsePillarTable, pillarFlags } from "../revocation";

const point = (label: string, easting: number, northing: number) => ({
  label,
  easting,
  northing,
});

describe("reading the pillar table", () => {
  it("takes a CSV with a pillar column", () => {
    const rows = parsePillarTable(
      "Pillar No,Easting,Northing\nSC/LA AB1,540000,720000\nSC/LA AB2,540020,720000\nSC/LA AB3,540020,720030"
    );
    expect(rows.map((r) => r.label)).toEqual([
      "SC/LA AB1",
      "SC/LA AB2",
      "SC/LA AB3",
    ]);
    expect(rows[1]).toMatchObject({ easting: 540020, northing: 720000 });
  });

  it("takes lines with a number before the coordinates, mN written first", () => {
    const rows = parsePillarTable(
      "SC/LA EA5411CAL  720000.000mN  540000.000mE\nDU 3522  720000.000 mN  540020.000 mE\n"
    );
    expect(rows).toEqual([
      point("SC/LA EA5411CAL", 540000, 720000),
      point("DU 3522", 540020, 720000),
    ]);
  });

  it("takes AutoCAD text, the number on its own line", () => {
    const rows = parsePillarTable(
      "PT 01\n  at point, X=540000.000  Y=720000.000  Z=0.000\nPT 02\n  at point, X=540020.000  Y=720000.000  Z=0.000\n"
    );
    expect(rows).toEqual([
      point("PT 01", 540000, 720000),
      point("PT 02", 540020, 720000),
    ]);
  });

  it("leaves an unreadable number empty and drops the closing corner", () => {
    const rows = parsePillarTable(
      "540000 720000\n540020 720000\n540020 720030\n540000 720000"
    );
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.label === "")).toBe(true);
  });
});

describe("flags", () => {
  const tolerance = { easting: 0.25, northing: 0.25 };
  const rows = [
    point("A1", 540000, 720000),
    point("A2", 540020, 720000),
    point("A3", 540020, 720030),
  ];
  const flags = (known: ReturnType<typeof point>[], crs = "EPSG:26331") =>
    pillarFlags(
      rows,
      "EPSG:26331",
      known.map((k) => ({ ...k, crs, where: "the register" })),
      tolerance
    ).map(flagText);

  it("says when a corner has another number, or a number another place", () => {
    expect(flags([point("B9", 540000.1, 720000)])).toEqual([
      "A1: the same corner is B9 in the register.",
    ]);
    expect(flags([point("a 2", 541000, 720000)])).toEqual([
      "A2: this number is at other coordinates in the register.",
    ]);
  });

  it("says nothing when they agree, or the systems differ", () => {
    expect(flags([point("A1", 540000.2, 720000)])).toEqual([]);
    expect(flags([point("B9", 540000, 720000)], "EPSG:26332")).toEqual([]);
  });

  it("notices one number on two corners of the plan", () => {
    const twice = [rows[0], point("A1", 540020, 720000), rows[2]];
    expect(
      pillarFlags(twice, "EPSG:26331", [], tolerance).map((f) => f.kind)
    ).toEqual(["place", "place"].slice(0, 1));
  });
});

describe("the two workflows", () => {
  it("moves a plan along its own stages", () => {
    expect(nextStage("REGULARIZATION", "ZONAL")).toBe("ZSO");
    expect(nextStage("REGULARIZATION", "ZSO")).toBe("EXAMINATION");
    expect(nextStage("REGULARIZATION", "EXAMINATION")).toBe("SURVEYOR_GENERAL");
    expect(nextStage("REVOCATION", "REVOCATION_2")).toBe("DIRECTOR_CADASTRAL");
    expect(nextStage("REVOCATION", "SIGNED")).toBeNull();
    expect(nextStage("REVOCATION", "ZONAL")).toBeNull();
    expect(FLOWS.REVOCATION).toHaveLength(5);
  });

  it("returns one step, or anywhere earlier from the Surveyor General", () => {
    expect(returnTargets("REVOCATION", "REVOCATION_1")).toEqual([]);
    expect(returnTargets("REVOCATION", "DIRECTOR_CADASTRAL")).toEqual([
      "REVOCATION_2",
    ]);
    expect(returnTargets("REVOCATION", "SURVEYOR_GENERAL")).toEqual([
      "REVOCATION_1",
      "REVOCATION_2",
      "DIRECTOR_CADASTRAL",
    ]);
    expect(returnTargets("REGULARIZATION", "ZSO")).toEqual(["ZONAL"]);
    expect(returnTargets("REGULARIZATION", "EXAMINATION")).toEqual(["ZSO"]);
  });
});
