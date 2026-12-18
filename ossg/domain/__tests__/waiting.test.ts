import { describe, expect, it } from "vitest";
import { badgeText, NO_WAITING } from "@/ossg/domain/waiting";

describe("badgeText", () => {
  it("shows nothing for none or an unknown count", () => {
    expect(badgeText(0)).toBeUndefined();
    expect(badgeText(undefined)).toBeUndefined();
    expect(badgeText(-2)).toBeUndefined();
  });

  it("shows the number, and 99+ above 99", () => {
    expect(badgeText(1)).toBe("1");
    expect(badgeText(99)).toBe("99");
    expect(badgeText(100)).toBe("99+");
    expect(badgeText(4000)).toBe("99+");
  });

  it("starts with nothing waiting", () => {
    expect(NO_WAITING).toEqual({
      regularization: 0,
      revocation: 0,
      clearanceApplications: 0,
    });
  });
});
