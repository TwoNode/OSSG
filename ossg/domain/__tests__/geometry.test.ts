import { describe, expect, it } from "vitest";
import { parseCoordinates, ringArea, ringProblems } from "../geometry";
import { responsibleOfficer } from "../cases";

const at = (easting: number, northing: number) => ({ easting, northing });
const square = [
  at(540000, 720000),
  at(540020, 720000),
  at(540020, 720030),
  at(540000, 720030),
];

describe("reading coordinates", () => {
  it("reads a CSV by its headings, whatever their order", () => {
    const csv =
      "Pillar No,Northing (m),Easting (m)\nA,720000,540000\nB,720000,540020\nC,720030,540020\nD,720030,540000\n";
    expect(parseCoordinates(csv)).toEqual({
      corners: square,
      problems: [],
      repeats: [],
    });
  });

  it("reads AutoCAD point listings and passes other lines over", () => {
    const text = [
      "LWPOLYLINE  Layer: 0",
      "  at point  X=540000.000  Y=720000.000  Z=   0.000",
      "  at point  X=540020.000  Y=720000.000  Z=   0.000",
      "  at point  X=540020.000  Y=720030.000  Z=   0.000",
      "  area 600.000",
      "  at point  X=540000.000  Y=720030.000  Z=   0.000",
    ].join("\n");
    expect(parseCoordinates(text).corners).toEqual(square);
  });

  it("reads plain lines and drops the closing point", () => {
    const text = [...square, square[0]]
      .map((p, i) => `PB${i + 1} ${p.easting} ${p.northing}`)
      .join("\r\n");
    expect(parseCoordinates(text).corners).toEqual(square);
  });

  it("leaves out a corner that repeats the one before, and says which line", () => {
    const text = [square[0], square[1], square[1], square[2], square[3]]
      .map((p) => `${p.easting} ${p.northing}`)
      .join("\n");
    const read = parseCoordinates(text);
    expect(read.corners).toEqual(square);
    expect(read.problems).toEqual([]);
    expect(read.repeats).toEqual([
      "Line 3 repeats the corner before it, so it was left out.",
    ]);
  });

  it("reads a closing point written twice as one closing point", () => {
    // Corner 9 and corner 1 were refused as "the same" before this.
    const text = [...square, square[0], square[0]]
      .map((p) => `${p.easting} ${p.northing}`)
      .join("\n");
    const read = parseCoordinates(text);
    expect(read.corners).toEqual(square);
    expect(ringProblems(read.corners)).toEqual([]);
    expect(read.repeats).toEqual([
      "Line 6 repeats the corner before it, so it was left out.",
    ]);
  });

  it("does not call a single closing point a repeat", () => {
    const text = [...square, square[0]]
      .map((p) => `${p.easting} ${p.northing}`)
      .join("\n");
    expect(parseCoordinates(text).repeats).toEqual([]);
  });

  it("says every line when several repeat, and counts past five", () => {
    // Line 1 is the first corner; the repeats of the second start at line 3.
    const typed = (repeats: number) =>
      [square[0], square[1], ...Array(repeats).fill(square[1]), square[2]]
        .concat(square[3])
        .map((p) => `${p.easting} ${p.northing}`)
        .join("\n");
    expect(parseCoordinates(typed(2)).repeats).toEqual([
      "Lines 3 and 4 repeat the corner before them, so they were left out.",
    ]);
    expect(parseCoordinates(typed(3)).repeats).toEqual([
      "Lines 3, 4 and 5 repeat the corner before them, so they were left out.",
    ]);
    expect(parseCoordinates(typed(7)).repeats).toEqual([
      "Lines 3, 4, 5, 6, 7 and 2 more repeat the corner before them, so they were left out.",
    ]);
    expect(parseCoordinates(typed(7)).corners).toEqual(square);
  });

  it("names the line that is wrong", () => {
    expect(parseCoordinates("540000, 720000\n540020.000").problems).toEqual([
      "Line 2: only one coordinate.",
    ]);
    expect(parseCoordinates("hello").problems).toEqual([
      "No coordinates found.",
    ]);
  });
});

describe("checking the shape", () => {
  it("measures and accepts a plot", () => {
    expect(ringArea(square)).toBe(600);
    expect(ringProblems(square)).toEqual([]);
  });

  it("refuses crossing sides, repeats and flat shapes", () => {
    const [a, b, c, d] = square;
    expect(ringProblems([a, c, b, d])[0]).toMatch(/cross/);
    expect(ringProblems([a, b, b, c])[0]).toMatch(/same/);
    expect(ringProblems([a, b])[0]).toMatch(/three corners/);
    expect(ringProblems([a, b, at(540040, 720000)]).length).toBeGreaterThan(0);
  });
});

describe("who is responsible", () => {
  const parents = new Map<string, string | null>([
    ["state", null],
    ["lga", "state"],
    ["ward", "lga"],
    ["other", "lga"],
  ]);

  it("takes the narrowest assignment", () => {
    const assigned = new Map([
      ["lga", "ada"],
      ["ward", "bola"],
    ]);
    expect(responsibleOfficer("ward", parents, assigned)).toBe("bola");
    expect(responsibleOfficer("other", parents, assigned)).toBe("ada");
    expect(responsibleOfficer("state", parents, assigned)).toBeNull();
  });
});
