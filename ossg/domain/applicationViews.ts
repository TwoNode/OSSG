/**
 * What the server sends about a Clearance applied for through Surfboard, to the
 * surveyor and to the officers. Pure types and small helpers.
 */
import type { CornerPreview, LonLat } from "./cases";
import type { PlanValue, PropertyType } from "./clearance";
import type { CrsCode } from "./geometry";
import type { Point } from "./matching";
import type {
  ApplicationFees,
  ApplicationStatus,
  ApprovalRole,
  LockKind,
} from "./surfboardClearance";

/** One of the surveyor's plans, with whether it can be submitted and why not. */
export type PlanOption = {
  id: string;
  planNumber: string;
  surveyTitle: string;
  planType: string;
  deededArea: string;
  /** Whether the plan holds easting and northing for every pillar. */
  hasCoordinates: boolean;
  /** Empty when it can be submitted. */
  problems: string[];
  /** Whether it could be the Layout Plan, and why not. */
  layoutProblems: string[];
  lock: LockKind | null;
};

export type ApplyOptions = {
  plans: PlanOption[];
  /** What keeps submissions off; empty when they are on. */
  blockers: string[];
  notice: { layoutLock: string; chartingFee: string };
  revenueCode: string;
  /** What the plan number asks for, for each property type. */
  asks: Record<PropertyType, string[]>;
  maxPlans: number;
};

export type ApplicationPlanInput = {
  planId: string;
  crs: CrsCode;
  /** Pasted or typed; empty to use the plan's own pillar coordinates. */
  coordinates?: string;
  values?: Record<string, string>;
  picks?: Record<string, string>;
};

export type ApplicationInput = {
  propertyType: PropertyType;
  layoutPlanId: string;
  plans: ApplicationPlanInput[];
};

export type PlanPreview = {
  planId: string;
  planNumber: string;
  surveyTitle: string;
  deededArea: string;
  areaSqm: number;
  areaName: string;
  corners: (Point & { match: CornerPreview })[];
  /** Corners the register has no number for: an estimate of the new pillars. */
  newPillars: number;
  fee: { area: number; clearance: number; charting: number };
  warnings: string[];
  /** Where the corners fall on Google's imagery. */
  onImagery: LonLat[];
};

export type ApplicationPreview = {
  plans: PlanPreview[];
  layout: { planNumber: string; surveyTitle: string };
  fees: ApplicationFees;
  notice: { layoutLock: string; chartingFee: string };
};

export type ApplicationRow = {
  id: string;
  status: ApplicationStatus;
  number: string | null;
  surveyorName: string | null;
  surconNumber: string;
  plans: number;
  total: number;
  /** When it was submitted, or created while still a draft. */
  date: string;
  /** Plan numbers, for the list. */
  planNumbers: string[];
};

export type ApplicationPage = {
  rows: ApplicationRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type QueryView = {
  id: string;
  raisedBy: string;
  officerName: string;
  text: string;
  createdAt: string;
  answeredAt: string | null;
  answerText: string | null;
};

export type ApplicationFileView = {
  kind: "PDF" | "CAD";
  /** Its place in the plan's list of that kind. */
  index: number;
  name: string;
};

export type ApplicationPlanView = {
  id: string;
  position: number;
  surfboardPlanId: string | null;
  propertyType: PropertyType;
  values: PlanValue[];
  crs: CrsCode;
  corners: Point[];
  areaSqm: number;
  areaName: string;
  deededArea: string;
  surveyTitle: string;
  /** The number the surveyor typed. */
  originalPlanNumber: string;
  /** The official number, once approved. */
  planNumber: string | null;
  /** The name on the plan's PDF; empty until read or typed. */
  nameOnPlan: string;
  pillarLabels: string[];
  ring: LonLat[];
  onImagery: LonLat[];
  fee: { area: number; clearance: number; charting: number };
  files: ApplicationFileView[];
};

export type ApplicationDetail = {
  id: string;
  status: ApplicationStatus;
  /** The Clearance Number, once approved. */
  number: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  createdAt: string;
  closedReason: string | null;
  version: number;
  surveyorName: string | null;
  surveyorEmail: string | null;
  surconNumber: string;
  fees: { clearance: number; charting: number; total: number };
  paid: number;
  plans: ApplicationPlanView[];
  layout: {
    planId: string | null;
    planNumber: string;
    surveyTitle: string;
    ring: LonLat[] | null;
  } | null;
  queries: QueryView[];
  approvals: { role: ApprovalRole; officerName: string; at: string }[];
  /** Whether the Charting Officer's approval was left out (a direct-route Clearance Officer approved first). */
  chartingSkipped: boolean;
  can: {
    /** Surveyor. */
    pay: boolean;
    delete: boolean;
    answer: boolean;
    /** Officer: the role they may approve as now, or why not. */
    approveAs: ApprovalRole | null;
    refusal: string | null;
    query: boolean;
    close: boolean;
    /** Officer: may change an approved plan, and what its plan number asks for. */
    amend: { asks: Record<PropertyType, string[]> } | null;
    /** Officer: may type the name on a plan before the application is decided. */
    name: boolean;
  };
  /** Officers: the Result sheet of an approved application (opens ready to print). */
  resultUrl: string | null;
};

/** The status a Clearance shows on the map and in queues. */
export function applicationStage(detail: {
  status: ApplicationStatus;
  approvals: { role: ApprovalRole }[];
  chartingSkipped: boolean;
}): { label: string; colour: "grey" | "blue" | "green" | "red" } {
  if (detail.status === "QUERIED") return { label: "Queried", colour: "red" };
  if (detail.status === "APPROVED") {
    return {
      label: detail.chartingSkipped
        ? "Clearance approved, charting pending"
        : "Clearance approved",
      colour: "green",
    };
  }
  if (detail.status === "CLOSED") return { label: "Closed", colour: "grey" };
  const charted = detail.approvals.some((a) => a.role === "CLEARANCE_CHARTING");
  return charted
    ? { label: "Charting approved", colour: "blue" }
    : { label: "Submitted", colour: "grey" };
}
