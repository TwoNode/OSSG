/**
 * The name on a Clearance plan, and changing a plan after the numbers were given
 * (ossg/docs/clearance.md "Changing an approved plan"). The Clearance Officer may
 * correct an approved plan's name, property type, plan number values and
 * coordinates, and reprint the Result sheet. The plan number keeps its counter
 * and only the parts that depend on what changed are written again. A pillar
 * number is kept for the same corner when the number of corners does not change.
 * Everything happens in one transaction, with the write-back to Surfboard before
 * it commits, so a refusal from Surfboard saves nothing.
 */
import { prisma } from "@/ossg/host/db";
import { ConflictError, NotFoundError } from "@/ossg/host/http";
import {
  completeHold,
  planPdfBytes,
  type OfficialNumbers,
} from "@/ossg/host/surfboardPlans";
import {
  FORMAT_OF_PROPERTY,
  LONGEST_PLAN_NAME,
  mayAmendApproved,
  mayClearDirectly,
  type AmendInput,
  type AmendPreview,
  type CornerChange,
  type PlanValue,
  type PropertyType,
} from "@/ossg/domain/clearance";
import { ringArea, type CrsCode } from "@/ossg/domain/geometry";
import { openRing, type Point } from "@/ossg/domain/matching";
import { planNumberText } from "@/ossg/domain/numbering";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { invalid } from "@/ossg/server/services/caseRules";
import { changedDraft } from "@/ossg/server/services/clearanceAccess";
import { asked } from "@/ossg/server/services/clearanceService";
import { readTitleBlock } from "@/ossg/server/services/planName";
import { locate, pathOf, readCorners } from "@/ossg/server/services/parcels";
import { reissuePlanNumber } from "@/ossg/server/services/planNumberService";
import {
  AmbiguousCornersError,
  numberingTransaction,
  renumberCorners,
} from "@/ossg/server/services/registerService";

/** A name as the plan writes it, trimmed; throws when there is none. */
function cleanName(text: string) {
  const name = text.replace(/\s+/g, " ").trim();
  if (!name) throw invalid("nameOnPlan", "Type the name on the plan.");
  if (name.length > LONGEST_PLAN_NAME) {
    throw invalid(
      "nameOnPlan",
      `The name may be at most ${LONGEST_PLAN_NAME} characters.`
    );
  }
  return name;
}

/**
 * Fills an empty name from a plan's PDF. A name already there is never replaced,
 * and a PDF that cannot be read leaves it for the officer to type.
 */
export async function fillNameFromPdf(
  actor: OssgActor,
  clearanceId: string,
  planId: string,
  pdf: Buffer
): Promise<string | null> {
  const plan = await prisma.ossgClearancePlan.findFirst({
    where: { id: planId, clearanceId },
    select: { nameOnPlan: true },
  });
  if (!plan || plan.nameOnPlan.trim()) return null;
  const { name } = await readTitleBlock(pdf);
  if (!name || name.length > LONGEST_PLAN_NAME) return null;

  return prisma.$transaction(async (tx) => {
    const changed = await tx.ossgClearancePlan.updateMany({
      where: { id: planId, clearanceId, nameOnPlan: "" },
      data: { nameOnPlan: name },
    });
    if (changed.count === 0) return null;
    await writeAudit(tx, actor, {
      action: "CLEARANCE_PLAN_NAME_READ",
      entity: "Clearance",
      entityId: clearanceId,
      after: { planId, nameOnPlan: name },
    });
    return name;
  });
}

/**
 * Reads the name of every plan of an application that has none, from the PDFs
 * the surveyor submitted. Best effort: whatever cannot be read is left for the
 * officer to type.
 */
export async function readApplicationNames(actor: OssgActor, id: string) {
  const plans = await prisma.ossgClearancePlan.findMany({
    where: {
      clearanceId: id,
      nameOnPlan: "",
      clearance: { source: "SURFBOARD" },
    },
    select: { id: true, snapshot: true },
  });
  for (const plan of plans) {
    const snapshot = plan.snapshot as {
      planNumber?: string;
      pdfFiles?: string[];
    } | null;
    const base = (snapshot?.planNumber ?? "plan").replace(/[\\/]/g, "_");
    for (const [index, stored] of (snapshot?.pdfFiles ?? []).entries()) {
      const bytes = await planPdfBytes(stored, `${base}-${index + 1}`);
      if (bytes && (await fillNameFromPdf(actor, id, plan.id, bytes))) break;
    }
  }
}

/** Who may type or change a plan's name while the Clearance is still being decided. */
function mustNameBeforeDecision(
  actor: OssgActor,
  found: { source: string; createdById: string }
) {
  const allowed =
    found.source === "DIRECT"
      ? mayClearDirectly(actor) && found.createdById === actor.id
      : mayAmendApproved(actor);
  if (!allowed) throw new NotFoundError("Clearance");
}

/**
 * Types or corrects the name on a plan before the Clearance is decided: the
 * officer's own draft, or an application from Surfboard that is still open.
 */
export async function setPlanName(
  actor: OssgActor,
  id: string,
  planId: string,
  text: string
) {
  const nameOnPlan = cleanName(text);
  await prisma.$transaction(async (tx) => {
    const found = await tx.ossgClearance.findUnique({
      where: { id },
      include: { plans: { where: { id: planId } } },
    });
    if (!found || found.plans.length === 0) throw new NotFoundError("Plan");
    mustNameBeforeDecision(actor, found);
    const open =
      found.status === "DRAFT" ||
      found.status === "SUBMITTED" ||
      found.status === "QUERIED";
    if (!open) {
      throw new ConflictError(
        "The Clearance is decided. Use Change this plan to correct the name."
      );
    }
    await tx.ossgClearancePlan.update({
      where: { id: planId },
      data: { nameOnPlan },
    });
    await writeAudit(tx, actor, {
      action: "CLEARANCE_PLAN_NAME_SET",
      entity: "Clearance",
      entityId: id,
      before: { planId, nameOnPlan: found.plans[0].nameOnPlan },
      after: { planId, nameOnPlan },
    });
  });
}

class Preview extends Error {
  constructor(public result: AmendPreview) {
    super("preview");
  }
}

type Shape = {
  corners: Point[];
  crs: CrsCode;
  areaId: string;
  areaName: string;
  areaSqm: number;
  changed: boolean;
};

type Plan = {
  id: string;
  position: number;
  propertyType: string;
  crs: string;
  corners: unknown;
  areaId: string;
  areaSqm: number;
  planNumber: string | null;
  pillarLabels: string[];
  surfboardPlanId: string | null;
  snapshot: unknown;
};

/** The shape the plan will have: the new coordinates, or the ones it has. */
async function shapeOf(
  stateId: string,
  plan: Plan,
  input: AmendInput
): Promise<Shape> {
  const typed = input.coordinates?.trim();
  if (!typed) {
    return {
      corners: plan.corners as Point[],
      crs: plan.crs as CrsCode,
      areaId: plan.areaId,
      areaName: await pathOf(stateId, plan.areaId),
      areaSqm: plan.areaSqm,
      changed: false,
    };
  }
  const crs = input.crs ?? (plan.crs as CrsCode);
  const corners = readCorners(typed);
  const area = await locate(crs, corners);
  if (area.stateId !== stateId) {
    throw invalid("coordinates", "Every plan must be in the same state.");
  }
  return {
    corners,
    crs,
    areaId: area.id,
    areaName: await pathOf(stateId, area.id),
    areaSqm: ringArea(corners),
    changed: true,
  };
}

/** What the plan number asks for, as the labelled list the plan keeps. */
async function valuesFor(propertyType: PropertyType, input: AmendInput) {
  const { format, asks } = await asked(propertyType);
  const values: PlanValue[] = asks.map((label) => ({
    label,
    value: (input.values?.[label] ?? "").trim(),
  }));
  if (format.enabled) {
    // Only what the officer typed: the state and area parts are checked on saving.
    const text = planNumberText(format.segments, {
      state: "X",
      area: "X",
      counter: 1,
      values: Object.fromEntries(values.map((v) => [v.label, v.value])),
    });
    if (!text.ok) throw invalid("values", text.problems[0]);
  }
  return values;
}

async function amend(
  actor: OssgActor,
  id: string,
  planId: string,
  input: AmendInput,
  save: boolean
): Promise<AmendPreview> {
  const nameOnPlan = cleanName(input.nameOnPlan);
  const head = await prisma.ossgClearance.findUnique({
    where: { id },
    include: { plans: { where: { id: planId } } },
  });
  if (!head || head.plans.length === 0) throw new NotFoundError("Plan");
  const allowed =
    head.source === "DIRECT"
      ? actor.isSuperAdmin || mayClearDirectly(actor)
      : mayAmendApproved(actor);
  if (!allowed) throw new NotFoundError("Clearance");
  if (head.status !== "APPROVED") {
    throw new ConflictError(
      "Only an approved Clearance can be changed this way."
    );
  }
  const stateId = head.stateId!;
  const plan = head.plans[0] as Plan & { nameOnPlan: string; values: unknown };

  // Read and checked before the transaction, as adding a plan does.
  const shape = await shapeOf(stateId, plan, input);
  const values = await valuesFor(input.propertyType, input);
  const valueMap = Object.fromEntries(values.map((v) => [v.label, v.value]));

  const run = () =>
    numberingTransaction(async (tx) => {
      // First, so two changes at once cannot both go through.
      const held = await tx.ossgClearance.updateMany({
        where: { id, status: "APPROVED", version: input.version },
        data: { version: { increment: 1 } },
      });
      if (held.count === 0) throw changedDraft();

      const number = await reissuePlanNumber(tx, actor, {
        stateId,
        format: FORMAT_OF_PROPERTY[input.propertyType],
        areaId: shape.areaId,
        planRef: plan.id,
        values: valueMap,
      });

      let labels = plan.pillarLabels;
      let changes: CornerChange[];
      let unused: string[] = [];
      let allKnown: boolean | undefined;
      const notices: string[] = [];
      if (shape.changed) {
        const renumbered = await renumberCorners(tx, actor, {
          stateId,
          series: "CLEARANCE",
          planRef: plan.id,
          crs: shape.crs,
          corners: shape.corners,
          picks: input.picks as unknown as Record<number, string> | undefined,
          previousLabels: plan.pillarLabels,
        });
        labels = renumbered.pillars.map((p) => p.label);
        changes = renumbered.pillars.map((p) => ({
          kind: p.outcome,
          label: p.label,
        }));
        unused = renumbered.unused;
        allKnown = renumbered.pillars.every(
          (p) => p.outcome !== "new" && p.outcome !== "moved"
        );
        const before = openRing(plan.corners as Point[]).length;
        const after = openRing(shape.corners).length;
        if (after < before) {
          notices.push(
            `${before - after} fewer corner${before - after === 1 ? "" : "s"}: ${unused.join(", ") || "no number"} ${unused.length === 1 ? "is" : "are"} no longer used by this plan and stay${unused.length === 1 ? "s" : ""} reserved.`
          );
        } else if (after > before) {
          const added = changes.filter((c) => c.kind === "new").length;
          notices.push(
            `${after - before} more corner${after - before === 1 ? "" : "s"}: ${added} new pillar number${added === 1 ? " is" : "s are"} given.`
          );
        }
        if (renumbered.shared.length) {
          notices.push(
            "Some corners share one pillar number. Check they are the same pillar."
          );
        }
      } else {
        changes = plan.pillarLabels.map((label) => ({ kind: "kept", label }));
      }

      const snapshot = plan.snapshot as { fromPillars?: boolean } | null;
      await tx.ossgClearancePlan.update({
        where: { id: plan.id },
        data: {
          propertyType: input.propertyType,
          values: values as never,
          nameOnPlan,
          ...(shape.changed
            ? {
                crs: shape.crs,
                corners: shape.corners as never,
                areaSqm: shape.areaSqm,
                areaId: shape.areaId,
                pillarLabels: labels,
                allKnown: allKnown ?? false,
                picks: input.picks ?? undefined,
                // The corners are no longer the surveyor's pillars in order.
                ...(snapshot
                  ? { snapshot: { ...snapshot, fromPillars: false } as never }
                  : {}),
              }
            : {}),
          planNumber: number.number,
        },
      });

      if (save && head.source === "SURFBOARD") {
        // The numbers go onto the Surfboard plans before this commits: if
        // Surfboard refuses, nothing here is saved.
        const rows = await tx.ossgClearancePlan.findMany({
          where: { clearanceId: id, surfboardPlanId: { not: null } },
          orderBy: { position: "asc" },
        });
        const official: OfficialNumbers[] = rows.map((row) => ({
          planId: row.surfboardPlanId!,
          planNumber: row.planNumber,
          pillarLabels: (row.snapshot as { fromPillars?: boolean } | null)
            ?.fromPillars
            ? row.pillarLabels
            : null,
        }));
        await completeHold(id, official);
      }

      await writeAudit(tx, actor, {
        action: "CLEARANCE_PLAN_AMENDED",
        entity: "Clearance",
        entityId: id,
        before: {
          planId: plan.id,
          nameOnPlan: plan.nameOnPlan,
          propertyType: plan.propertyType,
          values: plan.values,
          planNumber: plan.planNumber,
          pillarLabels: plan.pillarLabels,
          corners: plan.corners,
        },
        after: {
          planId: plan.id,
          nameOnPlan,
          propertyType: input.propertyType,
          values,
          planNumber: number.number,
          pillarLabels: labels,
          corners: shape.corners,
          unused,
        },
      });

      const preview: AmendPreview = {
        areaName: shape.areaName,
        areaSqm: shape.areaSqm,
        planNumber: { before: plan.planNumber, after: number.number },
        corners: shape.corners.map((corner, i) => ({
          ...corner,
          change: changes[i] ?? { kind: "pending" },
        })),
        unused,
        notices,
      };
      if (!save) throw new Preview(preview);
      return preview;
    });

  try {
    return await run();
  } catch (err) {
    if (err instanceof Preview) return err.result;
    if (!save && err instanceof AmbiguousCornersError) {
      // Not saved either way: say which corners need a pick.
      const byCorner = new Map(err.corners.map((c) => [c.corner, c]));
      return {
        areaName: shape.areaName,
        areaSqm: shape.areaSqm,
        planNumber: { before: plan.planNumber, after: null },
        corners: shape.corners.map((corner, i) => ({
          ...corner,
          change: byCorner.has(i)
            ? { kind: "ambiguous", candidates: byCorner.get(i)!.candidates }
            : { kind: "pending" },
        })),
        unused: [],
        notices: ["Pick the pillar for each marked corner, then check again."],
      };
    }
    throw err;
  }
}

/** What saving this change would do, worked out and rolled back. */
export const previewAmend = (
  actor: OssgActor,
  id: string,
  planId: string,
  input: AmendInput
) => amend(actor, id, planId, input, false);

/** Saves the change and writes the numbers to Surfboard when it is an application. */
export const amendPlan = (
  actor: OssgActor,
  id: string,
  planId: string,
  input: AmendInput
) => amend(actor, id, planId, input, true);
