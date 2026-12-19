/**
 * Approving a direct Clearance: every pillar number, plan number and the
 * Clearance Number are given together, or none.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@/ossg/host/db";
import { ConflictError } from "@/ossg/host/http";
import {
  FORMAT_OF_PROPERTY,
  missingForApproval,
  type PlanValue,
  type PropertyType,
} from "@/ossg/domain/clearance";
import { feeForArea } from "@/ossg/domain/fees";
import type { Point } from "@/ossg/domain/matching";
import { sendApplicationEmail } from "@/ossg/server/applicationEmail";
import { resultSheetUrl } from "@/ossg/server/resultLink";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  changedDraft,
  findDraft,
  touchDraft,
} from "@/ossg/server/services/clearanceAccess";
import { issuePlanNumber } from "@/ossg/server/services/planNumberService";
import {
  AmbiguousCornersError,
  numberCorners,
  numberingTransaction,
} from "@/ossg/server/services/registerService";
import { getSetting } from "@/ossg/server/services/settingsService";

/** The prefix and 8 random hexadecimal characters; taken again on a clash. */
async function freshNumber(tx: Prisma.TransactionClient, prefix: string) {
  for (let tries = 0; tries < 5; tries++) {
    const number = prefix + randomBytes(4).toString("hex").toUpperCase();
    const taken = await tx.ossgClearance.findUnique({
      where: { number },
      select: { id: true },
    });
    if (!taken) return number;
  }
  throw new ConflictError("No free Clearance Number was found. Try again.");
}

export async function approveClearance(
  actor: OssgActor,
  id: string,
  version: number
) {
  const result = await numberingTransaction(async (tx) => {
    const draft = await findDraft(actor, id, tx);
    if (draft.version !== version) throw changedDraft();
    // Holds the draft still: nothing can be added or removed from here on.
    await touchDraft(tx, id);
    const plans = await tx.ossgClearancePlan.findMany({
      where: { clearanceId: id },
      orderBy: { position: "asc" },
      include: { files: { select: { kind: true } } },
    });
    const missing = missingForApproval({
      hasReceipt: !!draft.receiptSha256,
      plans: plans.map((p) => ({
        position: p.position,
        kinds: p.files.map((f) => f.kind),
        nameOnPlan: p.nameOnPlan,
      })),
    });
    if (missing.length) throw new ConflictError(missing[0]);

    const fees = await getSetting("clearance.fees", tx);
    const prefix = await getSetting("clearance.numberPrefix", tx);
    let clearanceFee = 0;
    let chartingFee = 0;
    let versions = { tolerance: 0, numbering: 0 };
    const given: string[] = [];

    for (const plan of plans) {
      let numbered;
      try {
        numbered = await numberCorners(tx, actor, {
          stateId: draft.stateId!,
          series: "CLEARANCE",
          planRef: plan.id,
          crs: plan.crs,
          corners: plan.corners as unknown as Point[],
          picks: (plan.picks ?? undefined) as
            Record<number, string> | undefined,
        });
      } catch (err) {
        if (!(err instanceof AmbiguousCornersError)) throw err;
        // The register changed since the plan was added.
        throw new ConflictError(
          `Plan ${plan.position}: ${err.message} Remove the plan and add it again.`
        );
      }
      const planNumber = await issuePlanNumber(tx, actor, {
        stateId: draft.stateId!,
        format: FORMAT_OF_PROPERTY[plan.propertyType as PropertyType],
        areaId: plan.areaId,
        planRef: plan.id,
        values: Object.fromEntries(
          (plan.values as PlanValue[]).map((v) => [v.label, v.value])
        ),
      });
      given.push(
        `Plan ${plan.position}: plan number ${planNumber?.number ?? "not given"}. Pillar numbers ${numbered.pillars.map((p) => p.label).join(", ")}.`
      );
      await tx.ossgClearancePlan.update({
        where: { id: plan.id },
        data: {
          pillarLabels: numbered.pillars.map((p) => p.label),
          planNumber: planNumber?.number ?? null,
          allKnown: numbered.pillars.every((p) => !p.isNew),
        },
      });
      const fee = feeForArea(fees.value, plan.areaSqm);
      clearanceFee += fee.clearance;
      chartingFee += fee.charting;
      versions = numbered.versions;
    }

    const number = await freshNumber(tx, prefix.value);
    await tx.ossgClearance.update({
      where: { id },
      data: {
        status: "APPROVED",
        number,
        approvedAt: new Date(),
        clearanceFee,
        chartingFee,
        feeVersion: fees.version,
        toleranceVersion: versions.tolerance,
        numberingVersion: versions.numbering,
      },
    });
    await writeAudit(tx, actor, {
      action: "CLEARANCE_APPROVED",
      entity: "Clearance",
      entityId: id,
      after: {
        number,
        surconNumber: draft.surconNumber,
        plans: plans.length,
        clearanceFee,
        chartingFee,
      },
    });
    return {
      id,
      number,
      surveyorEmail: draft.surveyorEmail,
      surveyorName: draft.surveyorName,
      given,
    };
  });
  // Best effort, and only when the officer typed the surveyor's email.
  if (result.surveyorEmail) {
    await sendApplicationEmail({
      to: result.surveyorEmail,
      name: result.surveyorName ?? "",
      subject: `Clearance approved: ${result.number}`,
      lines: [
        `Your Clearance was approved. Its Clearance Number is ${result.number}.`,
        ...result.given,
        "Your Result sheet is ready. Open it with the button below and save it as a PDF.",
      ],
      resultUrl: resultSheetUrl(id),
    });
  }
  return { id: result.id, number: result.number };
}
