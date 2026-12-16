import { describe, expect, it } from "vitest";
import {
  LINK_MESSAGES,
  LINK_REASONS,
  normalizePlanNumber,
  notLinked,
  surconKey,
} from "../linkBack";

describe("normalizePlanNumber", () => {
  it("matches how Surfboard compares plan numbers", () => {
    expect(normalizePlanNumber("  lag/c/001/2026  ")).toBe("LAG/C/001/2026");
    expect(normalizePlanNumber("LAG  C  1_")).toBe("LAG C 1");
    expect(normalizePlanNumber("D/012.")).toBe("D/012");
    expect(normalizePlanNumber("D/012")).not.toBe(normalizePlanNumber("D012"));
    expect(normalizePlanNumber(null)).toBe("");
  });
});

describe("surconKey", () => {
  it("ignores case and spaces only", () => {
    expect(surconKey(" surcon_ab c12 ")).toBe("SURCON_ABC12");
    expect(surconKey("S/1")).not.toBe(surconKey("S1"));
    expect(surconKey(null)).toBe("");
  });
});

describe("link results", () => {
  it("has a message for every reason, and says nothing of whose plan it is", () => {
    for (const reason of LINK_REASONS) {
      expect(LINK_MESSAGES[reason]).toBeTruthy();
      expect(notLinked(reason)).toEqual({
        linked: false,
        reason,
        message: LINK_MESSAGES[reason],
      });
    }
  });
});
