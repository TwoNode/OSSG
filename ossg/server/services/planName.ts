/**
 * The name on a Regularization plan is not asked for when the plan is made: it
 * is read from the title block of the plan's PDF when the officer adds it, and
 * the officer types it only when the PDF cannot be read.
 */
import { prisma } from "@/ossg/host/db";
import { ConflictError } from "@/ossg/host/http";
import { extractPdfTextAndItems } from "@/ossg/host/recordCopy";
import { FLOWS } from "@/ossg/domain/cases";
import { nameFromDrawingText } from "@/ossg/domain/planName";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  changedElsewhere,
  findCase,
  holds,
  nameOf,
} from "@/ossg/server/services/caseRules";

/**
 * Fills an empty name from the PDF just uploaded. A PDF that cannot be read
 * leaves it for the officer to type, and a name already there is never replaced.
 */
export async function readNameOnPlan(
  actor: OssgActor,
  caseId: string,
  pdf: Buffer
): Promise<void> {
  const plan = await prisma.ossgCase.findUnique({ where: { id: caseId } });
  if (!plan || plan.nameOnPlan.trim()) return;

  let name: string | null;
  try {
    // The reader takes over the memory it is given, so it gets a copy.
    const { allText } = await extractPdfTextAndItems(Buffer.from(pdf));
    name = nameFromDrawingText(allText);
  } catch {
    return;
  }
  if (!name) return;

  await prisma.$transaction(async (tx) => {
    // Never over a name the officer typed meanwhile.
    const changed = await tx.ossgCase.updateMany({
      where: { id: caseId, nameOnPlan: "" },
      data: { nameOnPlan: name },
    });
    if (changed.count === 0) return;
    await tx.ossgCaseEvent.create({
      data: {
        caseId,
        action: "NAME_READ",
        stage: plan.stage,
        comment: name,
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
  });
}

/** The officer who holds a Regularization plan enters or corrects its name. */
export async function changeNameOnPlan(
  actor: OssgActor,
  caseId: string,
  input: { nameOnPlan: string; version: number }
) {
  const plan = await findCase(caseId);
  const first = FLOWS[plan.service][0];
  if (
    plan.service !== "REGULARIZATION" ||
    !(await holds(prisma, actor, plan, first))
  ) {
    throw new ConflictError("This plan is not with you.");
  }
  if (plan.version !== input.version) throw changedElsewhere();
  const nameOnPlan = input.nameOnPlan.trim();

  await prisma.$transaction(async (tx) => {
    const changed = await tx.ossgCase.updateMany({
      where: { id: caseId, version: input.version, stage: first },
      data: { nameOnPlan, version: { increment: 1 } },
    });
    if (changed.count === 0) throw changedElsewhere();
    await tx.ossgCaseEvent.create({
      data: {
        caseId,
        action: "NAME_CHANGED",
        stage: first,
        comment: nameOnPlan,
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CASE_NAME_CHANGED",
      entity: "Case",
      entityId: caseId,
      before: { nameOnPlan: plan.nameOnPlan },
      after: { nameOnPlan },
    });
  });
  return { nameOnPlan };
}
