import { describe, expect, it } from "vitest";
import {
  contentMatches,
  fileProblem,
  latestOfEachKind,
  MAX_DOCUMENT_BYTES,
} from "../documents";
import { hasReadableText, missingNumbers } from "../verification";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("files", () => {
  it("takes the right extension and size only", () => {
    expect(fileProblem("PDF", "Plan.PDF", 10)).toBeNull();
    expect(fileProblem("CAD", "plan.dxf", 10)).toBeNull();
    expect(fileProblem("CAD", "plan.pdf", 10)).toMatch(/dwg or .dxf/);
    expect(fileProblem("PDF", "plan.pdf", 0)).toMatch(/empty/);
    expect(fileProblem("PDF", "plan.pdf", MAX_DOCUMENT_BYTES + 1)).toMatch(
      /50 MB/
    );
  });

  it("looks at the first bytes", () => {
    expect(contentMatches("PDF", "a.pdf", bytes("%PDF-1.7"))).toBe(true);
    expect(contentMatches("PDF", "a.pdf", bytes("<html>"))).toBe(false);
    expect(contentMatches("CAD", "a.dwg", bytes("AC1032"))).toBe(true);
    expect(contentMatches("CAD", "a.dxf", bytes("0\nSECTION"))).toBe(true);
  });
});

describe("numbers on a drawing", () => {
  it("finds them however the text is spaced", () => {
    const text = "PLAN No. L A/IKJ/1  PBRG 0001 PBRG0002";
    expect(missingNumbers(text, "LA/IKJ/1", ["PBRG0001", "PBRG0002"])).toEqual(
      []
    );
    expect(missingNumbers(text, "LA/IKJ/9", ["PBRG0003"])).toEqual([
      "The plan number LA/IKJ/9 is not on the drawing.",
      "Pillar numbers not on the drawing: PBRG0003.",
    ]);
  });

  it("knows a scan has no text", () => {
    expect(hasReadableText("  \n ")).toBe(false);
  });
});

describe("the latest file of each kind", () => {
  it("keeps the first of each kind and drops the trail", () => {
    const list = [
      { id: "c2", kind: "PDF", version: 3 },
      { id: "c1", kind: "PDF", version: 2 },
      { id: "c0", kind: "PDF", version: 1 },
      { id: "d1", kind: "CAD", version: 1 },
    ];
    expect(latestOfEachKind(list).map((d) => d.id)).toEqual(["c2", "d1"]);
    expect(latestOfEachKind([])).toEqual([]);
  });
});
