/**
 * What the Result sheet prints, whichever route the Clearance came through (an
 * officer's direct Clearance or an application from Surfboard). Pure types and
 * the one mapper from a direct Clearance.
 */
import type { LonLat } from "./cases";
import type { ClearanceDetail, PlanValue, PropertyType } from "./clearance";
import type { CrsCode } from "./geometry";
import type { Point } from "./matching";

export type ResultSheetPlan = {
  id: string;
  position: number;
  propertyType: PropertyType;
  values: PlanValue[];
  crs: CrsCode;
  corners: Point[];
  areaSqm: number;
  areaName: string;
  pillarLabels: string[];
  planNumber: string | null;
  /** The name on the plan's PDF, as written there. */
  nameOnPlan: string;
  /** The corners where they fall on Google's imagery, not closed. */
  onImagery: LonLat[];
};

export type ResultSheetData = {
  number: string | null;
  approvedAt: string | null;
  surveyorName: string | null;
  surconNumber: string;
  surveyorCompany: string | null;
  /** The Clearance Officer whose name is printed under the signature line. */
  officerName: string;
  plans: ResultSheetPlan[];
};

/** A direct Clearance's sheet: the officer who prepared it is the one who approved it. */
export const sheetFromClearance = (d: ClearanceDetail): ResultSheetData => ({
  number: d.number,
  approvedAt: d.approvedAt,
  surveyorName: d.surveyorName,
  surconNumber: d.surconNumber,
  surveyorCompany: d.surveyorCompany,
  officerName: d.createdByName,
  plans: d.plans.map((p) => ({
    id: p.id,
    position: p.position,
    propertyType: p.propertyType,
    values: p.values,
    crs: p.crs,
    corners: p.corners,
    areaSqm: p.areaSqm,
    areaName: p.areaName,
    pillarLabels: p.pillarLabels,
    planNumber: p.planNumber,
    nameOnPlan: p.nameOnPlan,
    onImagery: p.onImagery,
  })),
});
