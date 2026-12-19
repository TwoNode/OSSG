/**
 * The Result sheet of an approved Clearance, for the surveyor who got the email
 * (no sign-in; the link carries a keyed hash, ossg/server/resultLink.ts) and
 * for the officers' own print page. One shape for both routes.
 */
import { prisma } from "@/ossg/host/db";
import { NotFoundError } from "@/ossg/host/http";
import type { ResultSheetData } from "@/ossg/domain/resultSheet";
import { sheetFromClearance } from "@/ossg/domain/resultSheet";
import { resultTokenOk } from "@/ossg/server/resultLink";
import {
  buildDetail,
  loadApplication,
} from "@/ossg/server/services/applicationView";
import { clearanceDetail } from "@/ossg/server/services/clearanceService";

/** The sheet of an approved Clearance, whichever route it came through. */
export async function resultSheetOf(id: string): Promise<ResultSheetData> {
  const row = await prisma.ossgClearance.findUnique({
    where: { id },
    select: { source: true, status: true },
  });
  if (!row || row.status !== "APPROVED") {
    throw new NotFoundError("Result sheet");
  }
  if (row.source === "DIRECT") {
    return sheetFromClearance(await clearanceDetail(id, null));
  }

  const found = await loadApplication(id);
  if (!found) throw new NotFoundError("Result sheet");
  const view = await buildDetail(found);
  // The Clearance Officer's approval completes it; fall back to the last one.
  const approver =
    view.approvals.find((a) => a.role === "CLEARANCE_OFFICER") ??
    view.approvals[view.approvals.length - 1];
  return {
    number: view.number,
    approvedAt: view.approvedAt,
    surveyorName: view.surveyorName,
    surconNumber: view.surconNumber,
    surveyorCompany: null,
    officerName: approver?.officerName ?? "",
    plans: view.plans.map((p) => ({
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
  };
}

/**
 * What the email link opens. A wrong link and an unapproved Clearance give the
 * same answer, so a stranger learns nothing from trying.
 */
export async function publicResultSheet(
  id: string,
  token: string
): Promise<ResultSheetData> {
  if (!resultTokenOk(id, token)) throw new NotFoundError("Result sheet");
  return resultSheetOf(id);
}
