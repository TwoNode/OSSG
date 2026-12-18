import { describe, expect, it } from "vitest";
import {
  nameFromDrawingText,
  titleBlockFromLayout,
  type DrawingItem,
} from "@/ossg/domain/planName";

const item = (text: string, x: number, y: number, height: number) =>
  ({ text, x, y, height }) satisfies DrawingItem;

const PAGE = 842;

/** The shape of the Office's drawings today, with made-up people. */
const title = (names: [string, number, number][] = []) => [
  item("REGULARIZATION AREA", 397, 740, 9.8),
  item("LAGOS STATE", 118, 736, 9.8),
  item("BADORE", 123, 711, 13.8),
  item("PLAN NO:LS / D / RG / LA 538", 84, 688, 9.8),
  ...names.map(([text, x, y]) => item(text, x, y, 11.9)),
  item("STREET", 229, 497, 9.4),
  item("36.71m", 293, 371, 7.9),
  item("PBRG5111", 398, 339, 7.9),
  item("(Sgd.) Some Surveyor", 396, 232, 9.8),
];

describe("titleBlockFromLayout", () => {
  it("reads the owner under the PLAN NO line and the number after it, as written", () => {
    expect(
      titleBlockFromLayout(title([["MR . TEST OWNERONE", 179, 642]]), PAGE)
    ).toEqual({ name: "MR . TEST OWNERONE", planNumber: "LS/D/RG/LA 538" });
  });

  it("joins two owners, one to a line, in the order written", () => {
    const read = titleBlockFromLayout(
      title([
        ["MR TEST OWNERONE", 179, 642],
        ["MRS TEST OWNERTWO", 203, 614],
      ]),
      PAGE
    );
    expect(read.name).toBe("MR TEST OWNERONE & MRS TEST OWNERTWO");
  });

  it("reads a number that stands in its own piece, whatever order the pieces come in", () => {
    const items = [
      item("MRS TEST OWNERONE", 190, 640, 11.9),
      item("LS / D / RG / LI1 / 656", 150, 688, 9.8),
      item("PLAN NO.:", 84, 688, 9.8),
    ];
    expect(titleBlockFromLayout(items, PAGE)).toEqual({
      name: "MRS TEST OWNERONE",
      planNumber: "LS/D/RG/LI1/656",
    });
  });

  it("gives no name when the first line below is not set larger, or is not a name", () => {
    // A label of the drawing in the same size as the PLAN NO line.
    expect(
      titleBlockFromLayout(
        title([["MR TEST OWNERONE", 179, 642]]).map((i) =>
          i.text.startsWith("MR ") ? { ...i, height: 9.8 } : i
        ),
        PAGE
      ).name
    ).toBeNull();
    // Larger type, but figures: an area or a bearing, not a name.
    expect(
      titleBlockFromLayout(title([["AREA: 854.267 SQ. MTS.", 179, 642]]), PAGE)
        .name
    ).toBeNull();
  });

  it("stops at the first line that is not an owner", () => {
    const read = titleBlockFromLayout(
      title([
        ["MR TEST OWNERONE", 179, 642],
        ["SCALE 1:500", 200, 622],
        ["MRS TEST OWNERTWO", 203, 600],
      ]),
      PAGE
    );
    expect(read.name).toBe("MR TEST OWNERONE");
  });

  it("looks only just below the PLAN NO line", () => {
    const far = title([["MR TEST OWNERONE", 179, 400]]);
    expect(titleBlockFromLayout(far, PAGE).name).toBeNull();
  });

  it("gives nothing for a drawing without a PLAN NO line, or text read letter by letter", () => {
    expect(
      titleBlockFromLayout([item("MR TEST OWNERONE", 100, 600, 11.9)], PAGE)
    ).toEqual({ name: null, planNumber: null });
    expect(
      titleBlockFromLayout(title([["M R  T E S T  O W N E R", 179, 642]]), PAGE)
        .name
    ).toBeNull();
  });

  it("gives no plan number that has no figure in it", () => {
    const items = [item("PLAN NO: PENDING", 84, 688, 9.8)];
    expect(titleBlockFromLayout(items, PAGE).planNumber).toBeNull();
  });
});

describe("nameFromDrawingText still reads the wording layout", () => {
  it("copies what is between BELONG TO and BEING", () => {
    expect(
      nameFromDrawingText(
        "PLAN SHEWING PROPERTY - SAID TO BELONG TO - TEST OWNERONE - BEING - SOME PLACE"
      )
    ).toBe("TEST OWNERONE");
  });
});
