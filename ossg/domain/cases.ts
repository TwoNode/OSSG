/**
 * The plans that move between officers, Regularization and Revocation: their
 * stages and who may act on them (ossg/docs/regularization.md, revocation.md). Pure.
 */
import type { DocumentView } from "./documents";
import type { PillarFlag } from "./revocation";
import type { VerificationDetails } from "./verificationDetails";
import type { SignedView } from "./signing";
import type { OssgRoleName } from "./roles";
import type { CrsCode } from "./geometry";
import type { Point } from "./matching";

export const CASE_SERVICES = ["REGULARIZATION", "REVOCATION"] as const;
export type CaseService = (typeof CASE_SERVICES)[number];

export const SERVICE_PATHS: Record<CaseService, string> = {
  REGULARIZATION: "/ossg/regularization",
  REVOCATION: "/ossg/revocation",
};

export const CASE_STAGES = [
  "ZONAL",
  "ZSO",
  "EXAMINATION",
  "REVOCATION_1",
  "REVOCATION_2",
  "DIRECTOR_CADASTRAL",
  "SURVEYOR_GENERAL",
  "SIGNED",
] as const;
export type CaseStage = (typeof CASE_STAGES)[number];

/** Each service's stages, in the order a plan passes them. */
export const FLOWS: Record<CaseService, CaseStage[]> = {
  REGULARIZATION: ["ZONAL", "ZSO", "EXAMINATION", "SURVEYOR_GENERAL", "SIGNED"],
  REVOCATION: [
    "REVOCATION_1",
    "REVOCATION_2",
    "DIRECTOR_CADASTRAL",
    "SURVEYOR_GENERAL",
    "SIGNED",
  ],
};

export const STAGE_LABELS: Record<CaseStage, string> = {
  ZONAL: "With Zonal Officer",
  ZSO: "With Zonal Survey Officer",
  EXAMINATION: "With Examination Officer",
  REVOCATION_1: "With Revocation Officer 1",
  REVOCATION_2: "With Revocation Officer 2",
  DIRECTOR_CADASTRAL: "With Director Cadastral",
  SURVEYOR_GENERAL: "With Surveyor General",
  SIGNED: "Signed",
};

/** The role that acts on a plan at each stage. A signed plan has none. */
export const STAGE_ROLES: Record<CaseStage, OssgRoleName | null> = {
  ZONAL: "ZONAL_OFFICER",
  ZSO: "ZONAL_SURVEY_OFFICER",
  EXAMINATION: "EXAMINATION_OFFICER",
  REVOCATION_1: "REVOCATION_OFFICER_1",
  REVOCATION_2: "REVOCATION_OFFICER_2",
  DIRECTOR_CADASTRAL: "DIRECTOR_CADASTRAL",
  SURVEYOR_GENERAL: "SURVEYOR_GENERAL",
  SIGNED: null,
};

/** The stage a plan goes to when this one is done with it. */
export function nextStage(
  service: CaseService,
  stage: CaseStage
): CaseStage | null {
  const at = FLOWS[service].indexOf(stage);
  return at < 0 ? null : (FLOWS[service][at + 1] ?? null);
}

/**
 * The stages a plan may be sent back to: the one before, except that the
 * Surveyor General may send it to any earlier one.
 */
export function returnTargets(
  service: CaseService,
  stage: CaseStage
): CaseStage[] {
  const at = FLOWS[service].indexOf(stage);
  if (at <= 0 || stage === "SIGNED") return [];
  const earlier = FLOWS[service].slice(0, at);
  return stage === "SURVEYOR_GENERAL" ? earlier : earlier.slice(-1);
}

/** The stages at which files may be put on a plan. */
export const UPLOAD_STAGES: Record<CaseService, CaseStage[]> = {
  REGULARIZATION: ["ZONAL", "ZSO", "EXAMINATION"],
  REVOCATION: ["REVOCATION_1"],
};

/** Who may download a signed plan. */
export const DOWNLOAD_ROLES: Record<CaseService, OssgRoleName[]> = {
  REGULARIZATION: ["EXAMINATION_OFFICER", "SURVEYOR_GENERAL"],
  REVOCATION: [
    "REVOCATION_OFFICER_2",
    "DIRECTOR_CADASTRAL",
    "SURVEYOR_GENERAL",
  ],
};

/**
 * How a plan is drawn on a map. A returned plan is red whatever its stage; one
 * that has not been sent on yet is an outline only.
 */
export function mapStyle(
  stage: CaseStage,
  returned: boolean
): { color: string; outline: boolean } {
  if (returned) return { color: "#DC2626", outline: false };
  if (stage === "DIRECTOR_CADASTRAL")
    return { color: "#EA580C", outline: false };
  if (stage === "SURVEYOR_GENERAL") return { color: "#2563EB", outline: false };
  if (stage === "SIGNED") return { color: "#15803D", outline: false };
  return {
    color: "#4B5563",
    outline: stage === "ZONAL" || stage === "REVOCATION_1",
  };
}

/** A stage in words, as a map label says it. */
export const stageLabel = (stage: CaseStage, returned: boolean) =>
  returned ? `Returned \u00b7 ${STAGE_LABELS[stage]}` : STAGE_LABELS[stage];

/** Longitude and latitude. */
export type LonLat = [number, number];

export type ParcelOnMap = {
  /** Closed: the last point repeats the first. */
  ring: LonLat[];
  pillars: { label: string; at: LonLat }[];
};

export type MapPlan = ParcelOnMap & {
  id: string;
  nameOnPlan: string;
  planNumber: string | null;
  stage: CaseStage;
  returned: boolean;
};

export type CaseMap = { plans: MapPlan[]; total: number };

/** The roles that open each service's plans. The Surveyor General opens both. */
export const SERVICE_ROLES: Record<CaseService, OssgRoleName[]> = {
  REGULARIZATION: [
    "ZONAL_OFFICER",
    "ZONAL_SURVEY_OFFICER",
    "EXAMINATION_OFFICER",
    "SURVEYOR_GENERAL",
  ],
  REVOCATION: [
    "REVOCATION_OFFICER_1",
    "REVOCATION_OFFICER_2",
    "DIRECTOR_CADASTRAL",
    "SURVEYOR_GENERAL",
  ],
};

export const mayOpen = (roles: OssgRoleName[], service: CaseService) =>
  SERVICE_ROLES[service].some((role) => roles.includes(role));

/** Anyone who opens some plan. */
export const CASE_ROLES: OssgRoleName[] = [
  ...new Set(CASE_SERVICES.flatMap((s) => SERVICE_ROLES[s])),
];

/**
 * Who is responsible for an area in a role: the officer assigned to the
 * narrowest area around it, or null when nobody is.
 */
export function responsibleOfficer(
  areaId: string,
  parentOf: Map<string, string | null>,
  assigned: Map<string, string>
): string | null {
  for (
    let node: string | null | undefined = areaId;
    node;
    node = parentOf.get(node)
  ) {
    const officer = assigned.get(node);
    if (officer) return officer;
  }
  return null;
}

export type CaseRow = {
  id: string;
  nameOnPlan: string;
  planNumber: string | null;
  areaName: string;
  stage: CaseStage;
  returned: boolean;
  updatedAt: string;
};

/**
 * A row of a plans list, with what the buttons on it need, so the officer can
 * work the list without opening each plan. What the check found, leg by leg, is
 * not here: it is read from the plan when the officer asks to see it.
 */
export type CaseListRow = CaseRow & {
  /** The plan's version, sent back with an approval so a stale row is refused. */
  version: number;
  /** The newest PDF and CAD file, or null when there is none. */
  pdfId: string | null;
  cadId: string | null;
  /** A signed copy exists and this officer's role may download it. */
  signedCopy: boolean;
  verification: Pick<
    VerificationView,
    "status" | "score" | "problems" | "current"
  > | null;
  /** What this officer may do with the plan from the list: only on their own queue. */
  can: { submit: boolean; approve: boolean };
  /** The stage an approval sends it to. */
  next: CaseStage | null;
};

export type CasePage = {
  rows: CaseListRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type CaseEventView = {
  id: string;
  action: string;
  stage: CaseStage;
  comment: string | null;
  actorName: string;
  createdAt: string;
};

export type VerificationView = {
  status: "PASSED" | "FAILED" | "NEEDS_REVIEW";
  score: number | null;
  /** What stops a pass. */
  problems: string[];
  checkedAt: string;
  /** False once the coordinates or the PDF have changed since. */
  current: boolean;
  /** What the check found, leg by leg; null on a check made before this was kept. */
  details: VerificationDetails | null;
};

export type CaseDetail = CaseRow & {
  service: CaseService;
  /** Revocation only: offline numbers that disagree with what is already held. */
  flags: PillarFlag[];
  location: string | null;
  crs: CrsCode;
  corners: Point[];
  pillarLabels: string[];
  onMap: ParcelOnMap;
  areaSqm: number;
  version: number;
  createdByName: string;
  createdAt: string;
  events: CaseEventView[];
  /** Newest first within each kind. */
  documents: DocumentView[];
  /** The last check of the drawing, or null if there has been none. */
  verification: VerificationView | null;
  /** What the signed-in officer may do now. */
  can: {
    changeCoordinates: boolean;
    /** Revocation Officer 1 may correct the plan number read from the drawing. */
    changePlanNumber: boolean;
    /** The Zonal Officer may type the name when the PDF could not give it. */
    changeName: boolean;
    upload: boolean;
    submit: boolean;
    approve: boolean;
    sign: boolean;
    /** Where this officer may send it back to; empty when they may not. */
    returnTo: CaseStage[];
  };
  /** Set once the Surveyor General has signed. */
  signed: SignedView | null;
  /** False when the officer may sign but has no signature on file. */
  hasSignature: boolean;
  /** Whether signing asks for the officer's password (a setting, off to begin with). */
  signNeedsPassword: boolean;
  /** Comments to pick from when returning. */
  savedComments: string[];
};

export type CornerPreview =
  | { kind: "registered"; label: string }
  | { kind: "new" }
  | { kind: "ambiguous"; candidates: { id: string; label: string }[] };

export type CasePreview = {
  corners: (Point & { match: CornerPreview })[];
  areaSqm: number;
  areaName: string;
  /** False when another officer, or nobody, holds this area. */
  yours: boolean;
  /** What the plan number format asks the officer to type. */
  asks: string[];
  /** Worth a look, but nothing is refused. */
  warnings?: string[];
};

export type NumberedCorner = {
  corner: number;
  label: string;
  isNew: boolean;
};

/** What came of sending a plan forward. */
export type CaseSent = {
  /** False when the drawing failed the check. */
  sent: boolean;
  verification: VerificationView;
  /** Nobody holds the next stage yet; the Super Admins were told. */
  nobodyAssigned: boolean;
};

export type CaseSaved = {
  id: string;
  planNumber: string | null;
  pillars: NumberedCorner[];
  /** Numbers no plan uses any more, after a change of shape. */
  freed: string[];
};
