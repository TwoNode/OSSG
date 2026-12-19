/**
 * Clearance applied for by a surveyor in Surfboard (ossg/docs/surfboard-clearance.md):
 * which plans may apply, what it costs, who may approve when, and what a lock
 * says. Pure, so the server, the screens and the tests share one definition.
 */
import { feeForArea, type FeeSchedule } from "./fees";
import type { OssgRoleName } from "./roles";

export type ApplicationStatus =
  "DRAFT" | "SUBMITTED" | "QUERIED" | "APPROVED" | "CLOSED";

export const APPLICATION_LABELS: Record<ApplicationStatus, string> = {
  DRAFT: "Not paid yet",
  SUBMITTED: "With the officers",
  QUERIED: "Queried",
  APPROVED: "Approved",
  CLOSED: "Closed",
};

/** While in one of these, the plans and the Layout Plan cannot be changed. */
export const LOCKING_STATUSES: ApplicationStatus[] = ["SUBMITTED", "QUERIED"];

export const MAX_APPLICATION_PLANS = 20;

export const LAYOUT_TYPES = ["APPROVED LAYOUT", "PROVISIONAL LAYOUT"];
const PROVISIONAL_TYPES = ["PROVISIONAL", "PROVISIONAL LAYOUT"];

/** What the server knows about a Surfboard plan, for these checks. */
export type PlanFacts = {
  ownerId: string | null;
  deleted: boolean;
  /** PENDING, LODGED, QUERIED or UNDER_REVIEW. */
  status: string;
  redCopyStatus: string;
  planType: string;
  inOpenTransfer: boolean;
  /** An application of its own: still going, or approved. */
  clearance: "NONE" | "OPEN" | "DONE";
};

/** Why this plan cannot be submitted for Clearance; empty when it can. */
export function planProblems(plan: PlanFacts, userId: string): string[] {
  const problems: string[] = [];
  if (plan.ownerId !== userId || plan.deleted) {
    problems.push("It is not one of your plans.");
  }
  if (plan.status !== "PENDING") {
    problems.push("It has been lodged, queried or is under review.");
  }
  if (plan.redCopyStatus !== "NOT_SUBMITTED") {
    problems.push("Its Certificate of Deposit has been submitted.");
  }
  if (PROVISIONAL_TYPES.includes(plan.planType)) {
    problems.push("A provisional plan cannot be cleared.");
  }
  if (plan.inOpenTransfer) {
    problems.push("A transfer of it is waiting.");
  }
  if (plan.clearance === "OPEN") problems.push("A Clearance is under way.");
  if (plan.clearance === "DONE") problems.push("It has already been cleared.");
  return problems;
}

/** Why this plan cannot be the Layout Plan; empty when it can. */
export function layoutProblems(
  plan: {
    planType: string;
    deleted: boolean;
    ownerId: string | null;
    sharedWith: string[];
  },
  userId: string,
  submittedIds: string[],
  planId: string
): string[] {
  const problems: string[] = [];
  if (!LAYOUT_TYPES.includes(plan.planType)) {
    problems.push("It is not an approved or provisional layout.");
  }
  if (plan.deleted) problems.push("It was deleted.");
  if (plan.ownerId !== userId && !plan.sharedWith.includes(userId)) {
    problems.push("It is neither yours nor shared with you.");
  }
  if (submittedIds.includes(planId)) {
    problems.push("It is one of the plans being submitted.");
  }
  return problems;
}

export type ApplicationFees = {
  perPlan: { area: number; clearance: number; charting: number }[];
  clearance: number;
  charting: number;
  total: number;
};

/** The fee of each plan, added up: one payment for the application. */
export function applicationFees(
  schedule: FeeSchedule,
  areasSqm: number[]
): ApplicationFees {
  const perPlan = areasSqm.map((a) => feeForArea(schedule, a));
  const clearance = perPlan.reduce((sum, f) => sum + f.clearance, 0);
  const charting = perPlan.reduce((sum, f) => sum + f.charting, 0);
  return {
    perPlan: perPlan.map(({ area, clearance, charting }) => ({
      area,
      clearance,
      charting,
    })),
    clearance,
    charting,
    total: clearance + charting,
  };
}

/** After an answer changes the plans: the difference to pay, or nothing. A lower fee is not refunded. */
export const topUpDue = (newTotal: number, alreadyPaid: number) =>
  Math.max(0, newTotal - alreadyPaid);

export type ApprovalRole = "CLEARANCE_CHARTING" | "CLEARANCE_OFFICER";

export const APPROVAL_ROLES: ApprovalRole[] = [
  "CLEARANCE_CHARTING",
  "CLEARANCE_OFFICER",
];

/**
 * Why this officer cannot approve as `role` now; null when they can. The
 * Clearance Officer approves last and finishes the application. One with the
 * direct-route switch may do it without charting; others wait for it.
 */
export function approvalRefusal(args: {
  role: ApprovalRole;
  officer: { roles: OssgRoleName[]; directRoute: boolean };
  status: ApplicationStatus;
  /** Roles with an approval that has not been voided. */
  approved: ApprovalRole[];
}): string | null {
  const { role, officer, status, approved } = args;
  if (status === "QUERIED") return "A query is open. Wait for the answer.";
  if (status !== "SUBMITTED") return "This application is not waiting for you.";
  if (!officer.roles.includes(role)) return "You do not hold that role.";
  if (approved.includes(role)) return "You have already approved it.";
  if (
    role === "CLEARANCE_OFFICER" &&
    !officer.directRoute &&
    !approved.includes("CLEARANCE_CHARTING")
  ) {
    return "Waiting for the Charting Officer.";
  }
  return null;
}

/** Roles an officer could approve as, whether or not it is their turn. */
export const approvalRolesOf = (roles: OssgRoleName[]): ApprovalRole[] =>
  APPROVAL_ROLES.filter((r) => roles.includes(r));

/** Whether an officer works the applications from Surfboard: reads, queries, approves. */
export const mayReviewApplications = (me: {
  isSuperAdmin: boolean;
  roles: OssgRoleName[];
}) => me.isSuperAdmin || approvalRolesOf(me.roles).length > 0;

/**
 * Whether an officer sees the Clearance map: those who work the applications,
 * and the Surveyor General, who looks at the map but does not open the
 * applications.
 */
export const maySeeClearanceMap = (me: {
  isSuperAdmin: boolean;
  roles: OssgRoleName[];
}) => mayReviewApplications(me) || me.roles.includes("SURVEYOR_GENERAL");

/** The colour of a Clearance approved by the direct route, on the Clearance map. */
export const DIRECT_CLEARANCE_COLOUR = "#7C3AED";

/** What the pillar, plan and result numbers are shown as to the surveyor. */
export type LockKind = "SUBMITTED" | "QUERIED" | "LAYOUT" | "CLEARED";

export const LOCK_TEXT: Record<LockKind, string> = {
  SUBMITTED: "It is in a Clearance application and cannot be changed.",
  QUERIED:
    "Its Clearance application has been queried: edit the plan, then answer the query.",
  LAYOUT: "It is the Layout Plan of a Clearance application.",
  CLEARED:
    "It has been cleared. Only its CAD and PDF files can be changed now.",
};

/** The word for what the surveyor tried, in a refusal. */
export type LockedAction =
  | "edited"
  | "deleted"
  | "shared"
  | "unshared"
  | "transferred"
  | "submitted for a Certificate of Deposit"
  | "removed with the account";

/** The most that applies to a plan at once: submitted or cleared beat layout. */
export function strongestLock(kinds: LockKind[]): LockKind | null {
  for (const kind of ["SUBMITTED", "QUERIED", "CLEARED", "LAYOUT"] as const) {
    if (kinds.includes(kind)) return kind;
  }
  return null;
}

/**
 * Whether this lock refuses this action. A submitted plan refuses everything, a
 * queried one everything but edits. A
 * Layout Plan may still be shared and sent for a Certificate of Deposit, but its
 * owner cannot edit, delete, unshare or transfer it. A cleared plan refuses
 * nothing here: its fields are fixed instead (`fieldsAreFixed`).
 */
export function lockRefuses(kind: LockKind, action: LockedAction): boolean {
  if (kind === "SUBMITTED") return true;
  // While queried the surveyor edits the plan to answer; nothing else moves.
  if (kind === "QUERIED") return action !== "edited";
  if (kind === "LAYOUT") {
    return (
      action !== "shared" && action !== "submitted for a Certificate of Deposit"
    );
  }
  return false;
}

/** A cleared plan keeps its numbers and shape; only its CAD and PDF files may change. */
export const fieldsAreFixed = (kind: LockKind | null) => kind === "CLEARED";

export const lockRefusalText = (
  planNumber: string,
  kind: LockKind,
  action: LockedAction
) => `${planNumber} cannot be ${action}. ${LOCK_TEXT[kind]}`;

/** The checks that keep submissions off, from the platform's readiness list. */
export const submissionBlockers = (readiness: string[]) =>
  readiness.filter(
    (p) => /revenue code/i.test(p) || /abbreviation|areas have not/i.test(p)
  );

/** Said to the surveyor before they apply, and kept next to the payment. */
export const APPLICATION_NOTICE = {
  layoutLock:
    "The Layout Plan is locked while any application that uses it is with the officers.",
  chartingFee:
    "The fee covers Clearance and Charting. It is not refunded if the application is closed.",
};
