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
  plans: { position: number; kinds: string[] }[];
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
  }
  return missing;
}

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
  can: { edit: boolean; correctSurcon: boolean };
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
