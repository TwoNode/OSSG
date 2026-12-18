import { describe, expect, it } from "vitest";
import { missingNumbers, prefixNotes } from "@/ossg/domain/verification";

describe("prefixNotes", () => {
  it("reads the note in every way the quotes are typed", () => {
    for (const note of [
      'ALL "RG" PILLARS ARE PREFIXED "PB"',
      "ALL ''RG'' PILLARS ARE PREFIXED ''PB''",
      "ALL “RG” PILLARS ARE PREFIXED “PB”",
      "all 'rg' pillars are prefixed with 'pb'",
      'NOTE:- ALL  "RG"  PILLARS\n ARE PREFIXED "PB" AND MORE',
    ]) {
      expect(prefixNotes(note)).toEqual([{ short: "RG", lead: "PB" }]);
    }
  });

  it("finds a note for each series", () => {
    expect(
      prefixNotes(
        'ALL "SN" PILLARS ARE PREFIXED "PB" ALL "RG" PILLARS ARE PREFIXED "PB"'
      )
    ).toEqual([
      { short: "SN", lead: "PB" },
      { short: "RG", lead: "PB" },
    ]);
  });

  it("finds nothing in a drawing without one", () => {
    expect(prefixNotes("PBRG8511 PBRG8512 SCALE 1:500")).toEqual([]);
  });
});

describe("missingNumbers with short pillar numbers", () => {
  const note = 'NOTE:- ALL "RG" PILLARS ARE PREFIXED "PB"';
  const labels = ["PBRG8511", "PBRG8512", "PBRG8513"];

  it("accepts a short number when the drawing says what it is prefixed with", () => {
    // Some in full, some short, as the Office draws them.
    const text = `RG8511 PBRG8512 RG8513 ${note}`;
    expect(missingNumbers(text, null, labels)).toEqual([]);
  });

  it("does not accept a short number without the note", () => {
    expect(missingNumbers("RG8511 PBRG8512 RG8513", null, labels)).toEqual([
      "Pillar numbers not on the drawing: PBRG8511, PBRG8513.",
    ]);
  });

  it("does not accept a short number under another series' note", () => {
    const text = `SN8511 PBRG8512 PBRG8513 ${note}`;
    expect(
      missingNumbers(text, null, ["PBSN8511", ...labels.slice(1)])
    ).toEqual(["Pillar numbers not on the drawing: PBSN8511."]);
  });

  it("does not take the note's other letters for a lead the label lacks", () => {
    const text = `RG8511 ${'ALL "RG" PILLARS ARE PREFIXED "XX"'}`;
    expect(missingNumbers(text, null, ["PBRG8511"])).toEqual([
      "Pillar numbers not on the drawing: PBRG8511.",
    ]);
  });

  it("still reports a number that is nowhere, and checks the plan number only when given", () => {
    const text = `RG8511 RG8512 ${note}`;
    expect(missingNumbers(text, null, labels)).toEqual([
      "Pillar numbers not on the drawing: PBRG8513.",
    ]);
    expect(missingNumbers(`${text} RG8513`, "LS/D/RG/LG/9", labels)).toEqual([
      "The plan number LS/D/RG/LG/9 is not on the drawing.",
    ]);
  });
});
