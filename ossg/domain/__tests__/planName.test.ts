import { describe, expect, it } from "vitest";
import { nameFromDrawingText } from "../planName";

/** The title block as the drawing's text comes out: one item per line, dashes alone. */
const block = (name: string) =>
  [
    "PLAN NO.: LA/0001",
    "CERTIFIED TRUE COPY OF ORIGINAL",
    "-PLAN SHEWING PROPERTY-",
    "-SAID TO BELONG TO-",
    "-",
    name,
    "-",
    "-BEING-",
    "-BLOCK 2 PLOT 2 OF SOME ESTATE, SOME AREA-",
    "-LAGOS STATE-",
    "-SCALE:- 1:500",
  ].join(" ");

describe("nameFromDrawingText", () => {
  it("copies the name between BELONG TO and BEING as written", () => {
    expect(
      nameFromDrawingText(block("EXAMPLE PROPERTIES DEVT. COMPANY LTD."))
    ).toBe("EXAMPLE PROPERTIES DEVT. COMPANY LTD.");
    expect(
      nameFromDrawingText(block("Mr. Ade Example & Mrs. Bola Example"))
    ).toBe("Mr. Ade Example & Mrs. Bola Example");
  });

  it("reads a name on the same line as the words before it", () => {
    expect(
      nameFromDrawingText(
        "PLAN SHEWING PROPERTY SAID TO BELONG TO - CHIEF A. EXAMPLE - BEING PLOT 4 SOMEWHERE"
      )
    ).toBe("CHIEF A. EXAMPLE");
  });

  it("accepts the other usual wordings", () => {
    expect(
      nameFromDrawingText(
        "PLAN SHEWING LANDED PROPERTY BELONGING TO MRS B EXAMPLE BEING LAND AT X"
      )
    ).toBe("MRS B EXAMPLE");
    expect(
      nameFromDrawingText("PLAN SHEWING PROPERTY OF MR C EXAMPLE BEING PLOT 1")
    ).toBe("MR C EXAMPLE");
  });

  it("copes with line breaks and extra spaces", () => {
    expect(
      nameFromDrawingText(
        "SAID TO BELONG TO\n\n  EXAMPLE   FAMILY \n BEING plot 9"
      )
    ).toBe("EXAMPLE FAMILY");
  });

  it("gives nothing when the drawing is not laid out like that", () => {
    expect(nameFromDrawingText("")).toBeNull();
    expect(
      nameFromDrawingText("PLAN NO.: LA/0001 SCALE 1:500 AREA 805.000 SQ. MTS")
    ).toBeNull();
    // No BEING after it, so where the name ends is unknown.
    expect(nameFromDrawingText("SAID TO BELONG TO MR D EXAMPLE")).toBeNull();
  });

  it("will not take an empty, absurd or letter-by-letter name", () => {
    expect(nameFromDrawingText(block("-"))).toBeNull();
    expect(nameFromDrawingText(block("12345"))).toBeNull();
    expect(
      nameFromDrawingText(block("E X A M P L E P R O P E R T I E S"))
    ).toBeNull();
    expect(nameFromDrawingText(block("A".repeat(201)))).toBeNull();
  });
});
