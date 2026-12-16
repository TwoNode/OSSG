/**
 * A surveyor's Clearance application, made from plans saved in Surfboard: what
 * the surveyor may choose, a preview, paying and submitting, and answering a
 * query. The officers' side is in applicationReview.ts.
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import {
  ConflictError,
  consumeRateLimit,
  NotFoundError,
  RateLimitError,
} from "@/ossg/host/http";
import { randomUUID } from "node:crypto";
import { checkReceiptPair } from "@/ossg/host/receipts";
import {
  claimPayment,
  holdPlans,
  plansForApplication,
  releaseHold,
  setHoldState,
  surveyorContact,
} from "@/ossg/host/surfboardPlans";
import {
  isClearanceRrr,
  lockPaymentRef,
} from "@/ossg/server/services/payments";
import { FORMAT_OF_PROPERTY, type PropertyType } from "@/ossg/domain/clearance";
import type {
  ApplicationDetail,
  ApplicationInput,
  ApplicationPage,
  ApplicationPreview,
  ApplyOptions,
  PlanOption,
} from "@/ossg/domain/applicationViews";
import {
  APPLICATION_NOTICE,
  layoutProblems,
  MAX_APPLICATION_PLANS,
  planProblems,
  submissionBlockers,
  topUpDue,
} from "@/ossg/domain/surfboardClearance";
import { invalid } from "@/ossg/server/services/caseRules";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  evaluateApplication,
  type Evaluated,
} from "@/ossg/server/services/applicationEvaluate";
import {
  buildDetail,
  loadApplication,
  CALLS_SURFBOARD,
  NO_ABILITIES,
  toRow,
  type PlanSnapshot,
} from "@/ossg/server/services/applicationView";
import { asked } from "@/ossg/server/services/clearanceService";
import { notify } from "@/ossg/server/services/notificationService";
import { lockKinds, clearanceOfPlans } from "@/ossg/server/services/planLocks";
import {
  getReadiness,
  getSetting,
} from "@/ossg/server/services/settingsService";

export const APPLICATION_PAGE_SIZE = 20;
const PAY_WINDOW_MS = 10 * 60 * 1000;
const PAY_ATTEMPTS = 10;

export type Receipts = { lasgReceiptUrl: string; remitaReceiptUrl: string };

/** The stand-in for an officer in the audit log: the surveyor, with no OSSG role. */
const surveyorActor = (userId: string, email: string, ip?: string) => ({
  id: userId,
  email,
  roles: [],
  isSuperAdmin: false,
  ip,
});

export async function applyOptions(
  userId: string,
  search: string
): Promise<ApplyOptions> {
  const [rows, readiness, revenueCode] = await Promise.all([
    plansForApplication(userId, search),
    getReadiness(),
    getSetting("clearance.revenueCode"),
  ]);
  const locks = await lockKinds(rows.map((r) => r.id));
  const asks = {} as Record<PropertyType, string[]>;
  for (const type of Object.keys(FORMAT_OF_PROPERTY) as PropertyType[]) {
    asks[type] = (await asked(type)).asks;
  }
  const plans: PlanOption[] = rows.map((row) => {
    const lock = locks.get(row.id)?.kind ?? null;
    const taken = row.ownerId === userId;
    return {
      id: row.id,
      planNumber: row.planNumber,
      surveyTitle: row.surveyTitle,
      planType: row.planType,
      deededArea: row.deededArea,
      hasCoordinates: Array.isArray(row.pillars) && row.pillars.length > 0,
      problems: taken
        ? planProblems(
            {
              ownerId: row.ownerId,
              deleted: row.deleted,
              status: row.status,
              redCopyStatus: row.redCopyStatus,
              planType: row.planType,
              inOpenTransfer: row.inOpenTransfer,
              clearance: lock === "CLEARED" ? "DONE" : lock ? "OPEN" : "NONE",
            },
            userId
          )
        : ["It is shared with you; only its owner can submit it."],
      layoutProblems: layoutProblems(
        {
          planType: row.planType,
          deleted: row.deleted,
          ownerId: row.ownerId,
          sharedWith: row.sharedWith,
        },
        userId,
        [],
        row.id
      ),
      lock,
    };
  });
  return {
    plans,
    blockers: submissionBlockers(readiness),
    notice: APPLICATION_NOTICE,
    revenueCode: revenueCode.value,
    asks,
    maxPlans: MAX_APPLICATION_PLANS,
  };
}

const previewOf = (evaluated: Evaluated): ApplicationPreview => ({
  plans: evaluated.plans.map((p, i) => ({
    planId: p.row.id,
    planNumber: p.row.planNumber,
    surveyTitle: p.row.surveyTitle,
    deededArea: p.row.deededArea,
    areaSqm: p.areaSqm,
    areaName: p.areaName,
    corners: p.matched,
    newPillars: p.matched.filter((c) => c.match.kind === "new").length,
    fee: evaluated.fees.perPlan[i],
    warnings: p.warnings,
    onImagery: p.onImagery,
  })),
  layout: {
    planNumber: evaluated.layout.row.planNumber,
    surveyTitle: evaluated.layout.row.surveyTitle,
  },
  fees: evaluated.fees,
  notice: APPLICATION_NOTICE,
});

export async function previewApplication(
  userId: string,
  input: ApplicationInput
): Promise<ApplicationPreview> {
  return previewOf(await evaluateApplication(userId, input));
}

/** The two receipts for one amount: Surfboard's check, then "one payment, one use". */
async function verifyPayment(
  userId: string,
  receipts: Receipts,
  amount: number,
  label: string
) {
  if (
    !(await consumeRateLimit(`ossg-apply-pay:${userId}`, undefined, {
      max: PAY_ATTEMPTS,
      windowMs: PAY_WINDOW_MS,
    }))
  ) {
    throw new RateLimitError();
  }
  const revenueCode = (await getSetting("clearance.revenueCode")).value;
  // The fee has kobo; the receipts are checked to the naira.
  const matches = (paid: number) => Math.abs(paid - amount) <= 1;
  const { remitaData, rrrUsedInSurfboard } = await checkReceiptPair(
    userId,
    receipts.lasgReceiptUrl,
    receipts.remitaReceiptUrl,
    { label, amount, tolerance: 1, revenueCode }
  );
  if (!matches(remitaData.amountBeforeFee)) {
    throw invalid(
      "remitaReceiptUrl",
      `The Remita receipt shows ₦${remitaData.amountBeforeFee.toLocaleString()}, but ₦${amount.toLocaleString()} is due.`
    );
  }
  const rrr: string = remitaData.rrr;
  if (rrrUsedInSurfboard || (await isClearanceRrr(prisma, rrr))) {
    throw invalid(
      "rrr",
      `This RRR (${rrr}) has already been used. Each payment can be used once.`
    );
  }
  return { rrr, paid: remitaData.amountBeforeFee as number };
}

const snapshotOf = (evaluated: Evaluated, i: number): PlanSnapshot => {
  const p = evaluated.plans[i];
  return {
    planNumber: p.row.planNumber,
    surveyTitle: p.row.surveyTitle,
    planType: p.row.planType,
    deededArea: p.row.deededArea,
    pdfFiles: p.row.pdfFiles,
    cadFiles: p.row.cadFiles,
    fee: evaluated.fees.perPlan[i],
    fromPillars: p.fromPillars,
  };
};

const layoutSnapshotOf = (evaluated: Evaluated) => ({
  planNumber: evaluated.layout.row.planNumber,
  surveyTitle: evaluated.layout.row.surveyTitle,
  ring: evaluated.layout.ring,
});

const changedPlans = () =>
  new ConflictError(
    "A plan changed while you were paying. Check it and apply again."
  );

async function officersOf(tx: Prisma.TransactionClient, roles: string[]) {
  const found = await tx.ossgOfficerRole.findMany({
    where: { role: { in: roles as never[] }, officer: { isActive: true } },
    select: { officerId: true },
  });
  return [...new Set(found.map((f) => f.officerId))];
}

/**
 * Checks the application again, takes the payment and submits. One payment for
 * the whole application; nothing is saved if anything fails.
 */
export async function submitApplication(
  userId: string,
  input: ApplicationInput,
  receipts: Receipts,
  ip?: string
): Promise<{ id: string }> {
  const blockers = submissionBlockers(await getReadiness());
  if (blockers.length) {
    throw new ConflictError(
      "Clearance applications are not open yet. The Office is still setting up."
    );
  }
  const evaluated = await evaluateApplication(userId, input);
  const payment = await verifyPayment(
    userId,
    receipts,
    evaluated.fees.total,
    "Clearance fee"
  );
  const contact = await surveyorContact(userId);
  if (!contact) throw new NotFoundError("Account");
  if (!contact.surconNumber) {
    throw new ConflictError(
      "Add your SURCON number to your Surfboard profile before applying."
    );
  }
  const surcon = contact.surconNumber;

  // The plans are held still in Surfboard first; if saving here then fails the
  // hold is released again (a lock that cannot be released is found by
  // ossg/scripts/reconcile-holds.ts).
  const applicationId = randomUUID();
  const ids = [
    ...evaluated.plans.map((p) => p.row.id),
    evaluated.layout.row.id,
  ];
  if ((await clearanceOfPlans(ids.slice(0, -1))).size > 0) {
    throw new ConflictError("A plan is already in a Clearance application.");
  }
  await holdPlans({
    applicationId,
    surveyorUserId: userId,
    layout: {
      id: evaluated.layout.row.id,
      updatedAt: evaluated.layout.row.updatedAt,
    },
    plans: evaluated.plans.map((p) => ({
      id: p.row.id,
      updatedAt: p.row.updatedAt,
    })),
    rrr: payment.rrr,
  });

  const saveApplication = async (): Promise<string> => {
    return prisma.$transaction(async (tx) => {
      await lockPaymentRef(tx, payment.rrr);
      if (await isClearanceRrr(tx, payment.rrr)) {
        throw invalid("rrr", "This payment was already used.");
      }
      if ((await clearanceOfPlans(ids.slice(0, -1), undefined, tx)).size > 0) {
        throw new ConflictError(
          "A plan is already in a Clearance application."
        );
      }

      const created = await tx.ossgClearance.create({
        data: {
          id: applicationId,
          source: "SURFBOARD",
          status: "SUBMITTED",
          stateId: evaluated.stateId,
          surconNumber: surcon,
          surveyorName: contact.name,
          surveyorEmail: contact.email,
          surveyorUserId: userId,
          createdById: userId,
          createdByName: contact.name,
          layoutPlanId: evaluated.layout.row.id,
          layoutSnapshot: layoutSnapshotOf(evaluated),
          submittedAt: new Date(),
          clearanceFee: evaluated.fees.clearance,
          chartingFee: evaluated.fees.charting,
          feeVersion: evaluated.feeVersion,
          plans: {
            create: evaluated.plans.map((p, i) => ({
              position: i + 1,
              propertyType: input.propertyType,
              values: p.values as unknown as Prisma.InputJsonValue,
              crs: p.input.crs,
              corners: p.corners as unknown as Prisma.InputJsonValue,
              picks: p.input.picks ?? undefined,
              areaSqm: p.areaSqm,
              areaId: p.areaId,
              surfboardPlanId: p.row.id,
              snapshot: snapshotOf(
                evaluated,
                i
              ) as unknown as Prisma.InputJsonValue,
            })),
          },
          payments: {
            create: {
              kind: "INITIAL",
              rrr: payment.rrr,
              amountDue: evaluated.fees.total,
              amountPaid: payment.paid,
              lasgReceiptUrl: receipts.lasgReceiptUrl,
              remitaReceiptUrl: receipts.remitaReceiptUrl,
            },
          },
        },
        select: { id: true },
      });
      await writeAudit(tx, surveyorActor(userId, contact.email, ip), {
        action: "APPLICATION_SUBMITTED",
        entity: "Clearance",
        entityId: created.id,
        after: {
          plans: evaluated.plans.map((p) => p.row.planNumber),
          layout: evaluated.layout.row.planNumber,
          total: evaluated.fees.total,
          rrr: payment.rrr,
        },
      });
      await notify(
        tx,
        { id: userId },
        await officersOf(tx, ["CLEARANCE_CHARTING", "CLEARANCE_OFFICER"]),
        [
          {
            title: "New Clearance application",
            body: `${contact.name} (${surcon}) applied for ${evaluated.plans.length} ${evaluated.plans.length === 1 ? "plan" : "plans"}.`,
            link: `/ossg/surfboard-clearance/${created.id}`,
          },
        ]
      );
      return created.id;
    });
  };

  let id: string;
  try {
    id = await saveApplication();
  } catch (err) {
    await releaseHold(applicationId, { unspent: true }).catch((e) =>
      console.error("Clearance hold not released", applicationId, e)
    );
    throw err;
  }
  return { id };
}

export async function listMine(
  userId: string,
  page: number
): Promise<ApplicationPage> {
  const where: Prisma.OssgClearanceWhereInput = {
    source: "SURFBOARD",
    surveyorUserId: userId,
  };
  const [rows, total] = await Promise.all([
    prisma.ossgClearance.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * APPLICATION_PAGE_SIZE,
      take: APPLICATION_PAGE_SIZE,
      include: {
        plans: { orderBy: { position: "asc" } },
        queries: true,
        approvals: true,
        payments: true,
      },
    }),
    prisma.ossgClearance.count({ where }),
  ]);
  return {
    rows: rows.map(toRow),
    total,
    page,
    pageSize: APPLICATION_PAGE_SIZE,
  };
}

async function mineOrThrow(userId: string, id: string) {
  const found = await loadApplication(id);
  if (
    !found ||
    found.source !== "SURFBOARD" ||
    found.surveyorUserId !== userId
  ) {
    throw new NotFoundError("Application");
  }
  return found;
}

export async function getMine(
  userId: string,
  id: string
): Promise<ApplicationDetail> {
  const found = await mineOrThrow(userId, id);
  const detail = await buildDetail(found);
  detail.can = {
    ...NO_ABILITIES,
    answer:
      found.status === "QUERIED" && found.queries.some((q) => !q.answeredAt),
  };
  return detail;
}

/**
 * The surveyor answers the open query. Their plans are read again from
 * Surfboard (or new coordinates are given), the fee is worked out again, and any
 * increase is paid before the application goes back to the officers, who approve
 * again.
 */
export async function answerQuery(
  userId: string,
  id: string,
  answer: {
    text: string;
    version: number;
    replacements?: Record<string, string>;
    receipts?: Receipts;
  },
  ip?: string
): Promise<{ topUp: number }> {
  const found = await mineOrThrow(userId, id);
  if (found.status !== "QUERIED") {
    throw new ConflictError("This application has no open query.");
  }
  if (found.version !== answer.version) {
    throw new ConflictError("This application changed. Reload and try again.");
  }
  const open = found.queries.find((q) => !q.answeredAt);
  if (!open) throw new ConflictError("This application has no open query.");
  const text = answer.text.trim();
  if (!text) throw invalid("text", "Write your answer.");
  if (text.length > 2000) {
    throw invalid("text", "Keep the answer under 2,000 characters.");
  }

  const type = found.plans[0].propertyType as PropertyType;
  const input: ApplicationInput = {
    propertyType: type,
    layoutPlanId: found.layoutPlanId!,
    plans: found.plans.map((plan) => {
      const snap = plan.snapshot as unknown as PlanSnapshot;
      const typed = answer.replacements?.[plan.surfboardPlanId!];
      const corners = plan.corners as unknown as {
        easting: number;
        northing: number;
      }[];
      return {
        planId: plan.surfboardPlanId!,
        crs: plan.crs as never,
        // Plans taken from the pillars are read again, so a corrected plan flows through.
        coordinates:
          typed ??
          (snap.fromPillars
            ? ""
            : corners.map((c) => `${c.easting}, ${c.northing}`).join("\n")),
        values: Object.fromEntries(
          (plan.values as { label: string; value: string }[]).map((v) => [
            v.label,
            v.value,
          ])
        ),
        picks: (plan.picks ?? undefined) as Record<string, string> | undefined,
      };
    }),
  };
  const evaluated = await evaluateApplication(userId, input, id);
  const paid = found.payments.reduce((sum, p) => sum + p.amountPaid, 0);
  const due = topUpDue(evaluated.fees.total, paid);
  const payment = due
    ? await (async () => {
        if (!answer.receipts) {
          throw invalid(
            "lasgReceiptUrl",
            `The fee is now ₦${evaluated.fees.total.toLocaleString()}. Pay the extra ₦${due.toLocaleString()} and attach the receipts.`
          );
        }
        return verifyPayment(
          userId,
          answer.receipts,
          due,
          "Clearance fee top-up"
        );
      })()
    : null;
  const contact = await surveyorContact(userId);

  await prisma.$transaction(async (tx) => {
    const changed = await tx.ossgClearance.updateMany({
      where: { id, status: "QUERIED", version: answer.version },
      data: {
        status: "SUBMITTED",
        version: { increment: 1 },
        clearanceFee: evaluated.fees.clearance,
        chartingFee: evaluated.fees.charting,
        feeVersion: evaluated.feeVersion,
        layoutSnapshot: layoutSnapshotOf(evaluated),
      },
    });
    if (changed.count === 0) {
      throw new ConflictError(
        "This application changed. Reload and try again."
      );
    }
    for (const [i, plan] of found.plans.entries()) {
      const next = evaluated.plans[i];
      await tx.ossgClearancePlan.update({
        where: { id: plan.id },
        data: {
          values: next.values as unknown as Prisma.InputJsonValue,
          crs: next.input.crs,
          corners: next.corners as unknown as Prisma.InputJsonValue,
          areaSqm: next.areaSqm,
          areaId: next.areaId,
          picks: next.input.picks ?? undefined,
          snapshot: snapshotOf(
            evaluated,
            i
          ) as unknown as Prisma.InputJsonValue,
        },
      });
    }
    await tx.ossgClearanceQuery.update({
      where: { id: open.id },
      data: { answeredAt: new Date(), answerText: text },
    });
    // Surfboard goes back from "queried" (the plans may be edited) to submitted.
    await setHoldState(id, "SUBMITTED");
    // The plans may have changed, so both officers approve again.
    await tx.ossgClearanceApproval.updateMany({
      where: { clearanceId: id, voidedAt: null },
      data: { voidedAt: new Date() },
    });
    if (payment) {
      await lockPaymentRef(tx, payment.rrr);
      if (await isClearanceRrr(tx, payment.rrr)) {
        throw invalid("rrr", "This payment was already used.");
      }
      await claimPayment(id, payment.rrr);
      await tx.ossgClearancePayment.create({
        data: {
          clearanceId: id,
          kind: "TOP_UP",
          rrr: payment.rrr,
          amountDue: due,
          amountPaid: payment.paid,
          lasgReceiptUrl: answer.receipts!.lasgReceiptUrl,
          remitaReceiptUrl: answer.receipts!.remitaReceiptUrl,
        },
      });
    }
    await writeAudit(tx, surveyorActor(userId, contact?.email ?? "", ip), {
      action: "APPLICATION_QUERY_ANSWERED",
      entity: "Clearance",
      entityId: id,
      after: { queryId: open.id, topUp: due, total: evaluated.fees.total },
    });
    await notify(
      tx,
      { id: userId },
      [open.officerId],
      [
        {
          title: "Query answered",
          body: `${found.surveyorName ?? "The surveyor"} answered your query on ${found.surconNumber}.`,
          link: `/ossg/surfboard-clearance/${id}`,
        },
      ]
    );
  }, CALLS_SURFBOARD);
  return { topUp: due };
}
