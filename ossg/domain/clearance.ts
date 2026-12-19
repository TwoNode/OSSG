/**
 * A Clearance of pillars and plan numbers by the direct route: the shapes the
 * server sends and the rules both sides use (ossg/docs/clearance.md). Pure.
 */
import type { LonLat, ParcelOnMap } from "./cases";
import type { CrsCode } from "./geometry";
import type { Point } from "./matching";
import type { PlanFormatName } from "./numbering";
import type { OssgRoleName } from "./roles";

export const PROPERTY_TYPES = ["PLOT", "APARTMENT"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  PLOT: "Plot",
  APARTMENT: "Apartment",
};

/** Which plan number format each property type uses. */
export const FORMAT_OF_PROPERTY: Record<PropertyType, PlanFormatName> = {
  PLOT: "clearancePlot",
  APARTMENT: "clearanceApartment",
};

export const CLEARANCE_FILE_KINDS = ["PDF", "CAD", "RECEIPT"] as const;
export type ClearanceFileKind = (typeof CLEARANCE_FILE_KINDS)[number];

export const MAX_CLEARANCE_PLANS = 50;

/** What a SURCON number may be written with. */
export const SURCON_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/_. -]{1,39}$/;

export type ClearanceStatus = "DRAFT" | "APPROVED";

/** Only a Clearance Officer with "direct route" switched on. */
export const mayClearDirectly = (officer: {
  roles: OssgRoleName[];
  directRoute: boolean;
}) => officer.directRoute && officer.roles.includes("CLEARANCE_OFFICER");

/** What a draft still lacks before it can be approved; empty when nothing. */
export function missingForApproval(draft: {
  hasReceipt: boolean;
  plans: { position: number; kinds: string[]; nameOnPlan: string }[];
}): string[] {
  const missing: string[] = [];
  if (!draft.hasReceipt) missing.push("Attach the receipt.");
  if (draft.plans.length === 0) missing.push("Add at least one plan.");
  for (const plan of draft.plans) {
    const lacks = [
      !plan.kinds.includes("PDF") && "PDF drawing",
      !plan.kinds.includes("CAD") && "CAD file",
    ].filter(Boolean);
    if (lacks.length) {
      missing.push(`Plan ${plan.position} needs its ${lacks.join(" and ")}.`);
    }
    if (!plan.nameOnPlan.trim()) missing.push(noNameText(plan.position));
  }
  return missing;
}

/** Said when a plan has no name yet: it is read from the PDF, or typed. */
export const noNameText = (position: number) =>
  `Plan ${position} needs the name on the plan. It is read from the PDF; type it if the PDF could not be read.`;

/** The longest name on a plan that is kept. */
export const LONGEST_PLAN_NAME = 200;

/**
 * Whether an officer may change an approved plan (its name, property type and
 * values, coordinates): a Clearance Officer, and the Super Admin.
 */
export const mayAmendApproved = (me: {
  isSuperAdmin: boolean;
  roles: OssgRoleName[];
}) => me.isSuperAdmin || me.roles.includes("CLEARANCE_OFFICER");

/** What changing an approved plan does to one corner's pillar number. */
export type CornerChange =
  /** The same number it had at this corner. */
  | { kind: "kept"; label: string }
  /** The number it had stays, and the pillar's place moves to this corner. */
  | { kind: "moved"; label: string }
  /** A number the register already gave at this place. */
  | { kind: "registered"; label: string }
  /** A number given now. */
  | { kind: "new"; label: string }
  /** Several numbers match: the officer picks one. */
  | { kind: "ambiguous"; candidates: { id: string; label: string }[] }
  /** Not worked out yet: other corners need a pick first. */
  | { kind: "pending" };

/** What saving a change to an approved plan would do, worked out without saving. */
export type AmendPreview = {
  areaName: string;
  areaSqm: number;
  planNumber: { before: string | null; after: string | null };
  corners: (Point & { change: CornerChange })[];
  /** Pillar numbers this plan stops using. They stay in the register, reserved. */
  unused: string[];
  notices: string[];
};

/** What an officer sends to change an approved plan. */
export type AmendInput = {
  /** The Clearance's version when it was read. */
  version: number;
  propertyType: PropertyType;
  /** What the plan number asks for, by label. */
  values?: Record<string, string>;
  nameOnPlan: string;
  /** Left out when the corners stay as they are. */
  crs?: CrsCode;
  coordinates?: string;
  picks?: Record<string, string>;
};

export type SurveyorDetails = {
  surconNumber: string;
  surveyorName: string | null;
  surveyorEmail: string | null;
  surveyorCompany: string | null;
  surveyorPhone: string | null;
};

/** What a SURCON number fills in; any part may be empty. */
export type SurveyorFound = {
  name: string | null;
  email: string | null;
  company: string | null;
  phone: string | null;
};

export type ClearanceFileView = {
  id: string;
  kind: ClearanceFileKind;
  version: number;
  fileName: string;
  sizeBytes: number;
  uploadedByName: string;
  createdAt: string;
};

/** Something the plan number asks the officer for. */
export type PlanValue = { label: string; value: string };

export type ClearancePlanView = {
  id: string;
  position: number;
  propertyType: PropertyType;
  values: PlanValue[];
  crs: CrsCode;
  corners: Point[];
  areaSqm: number;
  areaName: string;
  /** Empty until approval. */
  pillarLabels: string[];
  planNumber: string | null;
  nameOnPlan: string;
  allKnown: boolean;
  /** The surveyor's Surfboard plan was linked to this one (ossg/docs/link-back.md). */
  linked: boolean;
  onMap: ParcelOnMap & { ring: LonLat[] };
  /** The corners where they fall on Google's imagery, not closed. */
  onImagery: LonLat[];
  /** Newest first within each kind. */
  files: ClearanceFileView[];
};

export type ClearanceRow = {
  id: string;
  status: ClearanceStatus;
  number: string | null;
  surconNumber: string;
  surveyorName: string | null;
  plans: number;
  createdByName: string;
  /** When approved, or when a draft was last changed. */
  date: string;
};

export type ClearancePage = {
  rows: ClearanceRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type ClearanceDetail = SurveyorDetails & {
  id: string;
  status: ClearanceStatus;
  number: string | null;
  version: number;
  createdByName: string;
  createdAt: string;
  approvedAt: string | null;
  fees: { clearance: number; charting: number } | null;
  receipts: ClearanceFileView[];
  plans: ClearancePlanView[];
  /** What stops approval. */
  missing: string[];
  can: {
    edit: boolean;
    correctSurcon: boolean;
    /** Whether the officer may change an approved plan, and what its plan number asks for. */
    amend: { asks: Record<PropertyType, string[]> } | null;
  };
};

/** A line of the Super Admin's report: every direct Clearance. */
export type ClearanceReportRow = {
  id: string;
  number: string;
  approvedAt: string;
  officer: string;
  surconNumber: string;
  surveyorName: string | null;
  plans: number;
  areaSqm: number;
  clearanceFee: number;
  chartingFee: number;
  receipt: { id: string; fileName: string } | null;
  /** Plans whose every corner already had a number. */
  allKnownPlans: number;
  /** Plans the surveyor has linked in Surfboard. */
  linkedPlans: number;
};

export type ClearanceReport = {
  rows: ClearanceReportRow[];
  total: number;
  page: number;
  pageSize: number;
};
