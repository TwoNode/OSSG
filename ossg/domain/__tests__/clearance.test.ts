import { describe, expect, it } from "vitest";
import { mayAmendApproved, missingForApproval, noNameText } from "../clearance";

const plan = (over: Partial<{ kinds: string[]; nameOnPlan: string }> = {}) => ({
  position: 1,
  kinds: ["PDF", "CAD"],
  nameOnPlan: "Ada Owner",
  ...over,
});

describe("what a draft Clearance still lacks", () => {
  it("is nothing when the receipt, the files and the name are there", () => {
    expect(missingForApproval({ hasReceipt: true, plans: [plan()] })).toEqual(
      []
    );
  });

  it("asks for the name of every plan, in its own line", () => {
    expect(
      missingForApproval({
        hasReceipt: true,
        plans: [plan(), { ...plan({ nameOnPlan: "  " }), position: 2 }],
      })
    ).toEqual([noNameText(2)]);
    expect(noNameText(2)).toMatch(/^Plan 2 needs the name on the plan\./);
  });

  it("lists a missing file and a missing name separately", () => {
    expect(
      missingForApproval({
        hasReceipt: true,
        plans: [plan({ kinds: ["CAD"], nameOnPlan: "" })],
      })
    ).toEqual(["Plan 1 needs its PDF drawing.", noNameText(1)]);
  });
});

describe("who may change an approved plan", () => {
  it("is a Clearance Officer or the Super Admin", () => {
    expect(
      mayAmendApproved({ isSuperAdmin: false, roles: ["CLEARANCE_OFFICER"] })
    ).toBe(true);
    expect(mayAmendApproved({ isSuperAdmin: true, roles: [] })).toBe(true);
    expect(
      mayAmendApproved({ isSuperAdmin: false, roles: ["CLEARANCE_CHARTING"] })
    ).toBe(false);
    expect(mayAmendApproved({ isSuperAdmin: false, roles: [] })).toBe(false);
  });
});
