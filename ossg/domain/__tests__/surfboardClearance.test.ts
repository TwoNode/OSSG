import { describe, expect, it } from "vitest";
import type { FeeSchedule } from "../fees";
import {
  applicationFees,
  approvalRefusal,
  fieldsAreFixed,
  layoutProblems,
  lockRefuses,
  mayReviewApplications,
  maySeeClearanceMap,
  planProblems,
  strongestLock,
  submissionBlockers,
  topUpDue,
  type PlanFacts,
} from "../surfboardClearance";

const schedule: FeeSchedule = {
  bands: [
    { from: 1, to: 1099, clearance: 100_000, charting: 30_000 },
    { from: 1100, to: 2099, clearance: 200_000, charting: 60_000 },
  ],
  step: { size: 1000, clearance: 100_000, charting: 30_000 },
};

const plan = (over: Partial<PlanFacts> = {}): PlanFacts => ({
  ownerId: "u1",
  deleted: false,
  status: "PENDING",
  redCopyStatus: "NOT_SUBMITTED",
  planType: "REGULAR",
  inOpenTransfer: false,
  clearance: "NONE",
  ...over,
});

describe("planProblems", () => {
  it("accepts a plain pending plan of the surveyor's own", () => {
    expect(planProblems(plan(), "u1")).toEqual([]);
  });

  it.each([
    ["someone else's", { ownerId: "u2" }],
    ["deleted", { deleted: true }],
    ["lodged", { status: "LODGED" }],
    ["queried", { status: "QUERIED" }],
    ["under review", { status: "UNDER_REVIEW" }],
    ["with a Certificate of Deposit submitted", { redCopyStatus: "SUBMITTED" }],
    ["provisional", { planType: "PROVISIONAL" }],
    ["a provisional layout", { planType: "PROVISIONAL LAYOUT" }],
    ["in a transfer", { inOpenTransfer: true }],
    ["in a Clearance", { clearance: "OPEN" as const }],
    ["already cleared", { clearance: "DONE" as const }],
  ])("refuses a plan that is %s", (_, over) => {
    expect(planProblems(plan(over), "u1")).toHaveLength(1);
  });
});

describe("layoutProblems", () => {
  const layout = {
    planType: "APPROVED LAYOUT",
    deleted: false,
    ownerId: "u1",
    sharedWith: [] as string[],
  };

  it("accepts the surveyor's own and a shared layout", () => {
    expect(layoutProblems(layout, "u1", ["p1"], "L")).toEqual([]);
    expect(
      layoutProblems(
        { ...layout, ownerId: "u2", sharedWith: ["u1"] },
        "u1",
        [],
        "L"
      )
    ).toEqual([]);
  });

  it("refuses another type, a stranger's plan and one of the submitted plans", () => {
    expect(
      layoutProblems({ ...layout, planType: "REGULAR" }, "u1", [], "L")
    ).toHaveLength(1);
    expect(
      layoutProblems({ ...layout, ownerId: "u2" }, "u1", [], "L")
    ).toHaveLength(1);
    expect(layoutProblems(layout, "u1", ["L"], "L")).toHaveLength(1);
  });
});

describe("applicationFees", () => {
  it("adds every plan's fee: one payment", () => {
    const fees = applicationFees(schedule, [1099.0004, 1099.001, 3000]);
    // 1099.0004 rounds to 1099 (first band); 1099.001 rounds up to 1100 (second band).
    expect(fees.perPlan.map((p) => p.area)).toEqual([1099, 1100, 3000]);
    expect(fees.clearance).toBe(100_000 + 200_000 + 300_000);
    expect(fees.charting).toBe(30_000 + 60_000 + 90_000);
    expect(fees.total).toBe(fees.clearance + fees.charting);
  });

  it("refuses an area of nothing", () => {
    expect(() => applicationFees(schedule, [0])).toThrow();
  });
});

describe("topUpDue", () => {
  it("asks for the difference, and never refunds", () => {
    expect(topUpDue(500, 300)).toBe(200);
    expect(topUpDue(300, 500)).toBe(0);
  });
});

describe("approvalRefusal", () => {
  const charting = {
    roles: ["CLEARANCE_CHARTING" as const],
    directRoute: false,
  };
  const officer = { roles: ["CLEARANCE_OFFICER" as const], directRoute: false };
  const direct = { roles: ["CLEARANCE_OFFICER" as const], directRoute: true };
  const base = { status: "SUBMITTED" as const, approved: [] };

  it("lets the Charting Officer approve first", () => {
    expect(
      approvalRefusal({
        ...base,
        role: "CLEARANCE_CHARTING",
        officer: charting,
      })
    ).toBeNull();
  });

  it("makes an ordinary Clearance Officer wait for charting", () => {
    expect(
      approvalRefusal({ ...base, role: "CLEARANCE_OFFICER", officer })
    ).toMatch(/Charting/);
    expect(
      approvalRefusal({
        ...base,
        role: "CLEARANCE_OFFICER",
        officer,
        approved: ["CLEARANCE_CHARTING"],
      })
    ).toBeNull();
  });

  it("lets a direct-route Clearance Officer approve at any time", () => {
    expect(
      approvalRefusal({ ...base, role: "CLEARANCE_OFFICER", officer: direct })
    ).toBeNull();
  });

  it("stops everyone while a query is open, and after approval or closure", () => {
    for (const status of ["QUERIED", "APPROVED", "CLOSED", "DRAFT"] as const) {
      expect(
        approvalRefusal({
          ...base,
          status,
          role: "CLEARANCE_OFFICER",
          officer: direct,
        })
      ).not.toBeNull();
    }
  });

  it("refuses a role the officer does not hold, and a second approval", () => {
    expect(
      approvalRefusal({ ...base, role: "CLEARANCE_CHARTING", officer })
    ).toMatch(/role/);
    expect(
      approvalRefusal({
        ...base,
        role: "CLEARANCE_CHARTING",
        officer: charting,
        approved: ["CLEARANCE_CHARTING"],
      })
    ).toMatch(/already/);
  });
});

describe("locks", () => {
  it("lets the strongest lock win", () => {
    expect(strongestLock(["LAYOUT", "SUBMITTED"])).toBe("SUBMITTED");
    expect(strongestLock(["LAYOUT", "CLEARED"])).toBe("CLEARED");
    expect(strongestLock([])).toBeNull();
  });

  it("refuses everything for a submitted plan", () => {
    for (const action of [
      "edited",
      "deleted",
      "shared",
      "unshared",
      "transferred",
    ] as const) {
      expect(lockRefuses("SUBMITTED", action)).toBe(true);
    }
    expect(
      lockRefuses("SUBMITTED", "submitted for a Certificate of Deposit")
    ).toBe(true);
  });

  it("lets a queried plan be edited and nothing else", () => {
    expect(lockRefuses("QUERIED", "edited")).toBe(false);
    for (const action of [
      "deleted",
      "shared",
      "unshared",
      "transferred",
    ] as const) {
      expect(lockRefuses("QUERIED", action)).toBe(true);
    }
    expect(strongestLock(["QUERIED", "LAYOUT"])).toBe("QUERIED");
  });

  it("keeps a layout's owner from editing, deleting, unsharing or transferring it", () => {
    for (const action of [
      "edited",
      "deleted",
      "unshared",
      "transferred",
      "removed with the account",
    ] as const) {
      expect(lockRefuses("LAYOUT", action)).toBe(true);
    }
    expect(lockRefuses("LAYOUT", "shared")).toBe(false);
    expect(
      lockRefuses("LAYOUT", "submitted for a Certificate of Deposit")
    ).toBe(false);
  });

  it("fixes a cleared plan's fields and refuses nothing else", () => {
    expect(fieldsAreFixed("CLEARED")).toBe(true);
    expect(fieldsAreFixed("LAYOUT")).toBe(false);
    expect(
      lockRefuses("CLEARED", "submitted for a Certificate of Deposit")
    ).toBe(false);
  });
});

describe("submissionBlockers", () => {
  it("keeps only what stops submissions", () => {
    expect(
      submissionBlockers([
        "The Clearance revenue code is still the placeholder.",
        "No officer has the Surveyor General role.",
        "3 state, LGA or LCDA abbreviations are missing.",
        "The administrative areas have not been loaded.",
      ])
    ).toHaveLength(3);
  });
});

describe("who sees the Clearance map", () => {
  const who = (roles: string[], isSuperAdmin = false) => ({
    isSuperAdmin,
    roles: roles as never,
  });

  it("the Clearance officers and the Super Admin work the applications and see the map", () => {
    for (const me of [
      who(["CLEARANCE_CHARTING"]),
      who(["CLEARANCE_OFFICER"]),
      who([], true),
    ]) {
      expect(mayReviewApplications(me)).toBe(true);
      expect(maySeeClearanceMap(me)).toBe(true);
    }
  });

  it("the Surveyor General sees the map without working the applications", () => {
    const me = who(["SURVEYOR_GENERAL"]);
    expect(maySeeClearanceMap(me)).toBe(true);
    expect(mayReviewApplications(me)).toBe(false);
  });

  it("no one else sees it", () => {
    for (const roles of [
      ["ZONAL_OFFICER"],
      ["EXAMINATION_OFFICER"],
      ["REVOCATION_OFFICER_1"],
      ["DIRECTOR_CADASTRAL"],
      [],
    ]) {
      expect(maySeeClearanceMap(who(roles))).toBe(false);
    }
  });
});
