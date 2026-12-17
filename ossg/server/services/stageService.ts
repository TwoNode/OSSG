/**
 * Moving a plan between stages: sending it on, approving it and returning it
 * (ossg/docs/regularization.md "Stages"). Each move, its history line, its audit
 * entry and its message happen together or not at all.
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import { ConflictError } from "@/ossg/host/http";
import {
  FLOWS,
  nextStage,
  returnTargets,
  STAGE_ROLES,
  type CaseSent,
  type CaseService,
  type CaseStage,
} from "@/ossg/domain/cases";
import {
  nobodyAssignedMessage,
  planReturnedMessage,
  planWaitingMessage,
  type NotificationMessage,
} from "@/ossg/domain/notifications";
import { NAME_NOT_READ } from "@/ossg/domain/planName";
import { AREA_ROLES, OSSG_ROLE_LABELS } from "@/ossg/domain/roles";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { officerFor } from "@/ossg/server/services/caseAccess";
import {
  changedElsewhere,
  findCase,
  holds,
  invalid,
  nameOf,
} from "@/ossg/server/services/caseRules";
import { verifyNewest } from "@/ossg/server/services/caseVerification";
import {
  notify,
  notifySuperAdmins,
} from "@/ossg/server/services/notificationService";

type Plan = Awaited<ReturnType<typeof findCase>>;

type Move = {
  from: CaseStage;
  to: CaseStage;
  action: "SUBMITTED" | "APPROVED" | "RETURNED";
  comment?: string;
  /** What goes in the audit entry besides the new stage. */
  note?: Record<string, string>;
};

/** The plan, if this officer holds it at a stage that allows this and saw it as it is. */
async function held(
  actor: OssgActor,
  caseId: string,
  version: number,
  allows: (service: CaseService, stage: CaseStage) => boolean
): Promise<{ plan: Plan; stage: CaseStage }> {
  const plan = await findCase(caseId);
  if (
    !allows(plan.service, plan.stage) ||
    !(await holds(prisma, actor, plan, plan.stage))
  ) {
    throw new ConflictError("This plan is not with you.");
  }
  if (plan.version !== version) throw changedElsewhere();
  return { plan, stage: plan.stage };
}

/** Tells whoever must act next; returns true when nobody is assigned to. */
async function tell(
  tx: Prisma.TransactionClient,
  actor: OssgActor,
  plan: Plan,
  stage: CaseStage,
  message: (label: string) => NotificationMessage
): Promise<boolean> {
  const role = STAGE_ROLES[stage];
  if (!role) return false;
  const label = plan.planNumber ?? (plan.nameOnPlan || NAME_NOT_READ);

  const inAreas = AREA_ROLES.includes(role);
  const ids = !inAreas
    ? (
        await tx.ossgOfficer.findMany({
          where: { isActive: true, roles: { some: { role } } },
          select: { id: true },
        })
      ).map((o) => o.id)
    : [await officerFor(tx, role, plan.areaId)].filter((id) => id !== null);

  if (ids.length) {
    await notify(tx, actor, ids, [message(label)]);
    return false;
  }
  const area = await tx.ossgAdminArea.findUniqueOrThrow({
    where: { id: plan.areaId },
  });
  await notifySuperAdmins(tx, actor, [
    nobodyAssignedMessage(
      plan.id,
      label,
      OSSG_ROLE_LABELS[role],
      inAreas ? area.name : null,
      plan.service
    ),
  ]);
  return true;
}

async function move(
  actor: OssgActor,
  plan: Plan,
  { from, to, action, comment, note }: Move,
  message: (label: string) => NotificationMessage
) {
  return prisma.$transaction(async (tx) => {
    const moved = await tx.ossgCase.updateMany({
      where: { id: plan.id, version: plan.version, stage: from },
      data: {
        stage: to,
        returned: action === "RETURNED",
        version: { increment: 1 },
      },
    });
    if (moved.count === 0) throw changedElsewhere();
    // The last check still describes this shape.
    await tx.ossgVerification.updateMany({
      where: { caseId: plan.id, caseVersion: plan.version },
      data: { caseVersion: plan.version + 1 },
    });
    await tx.ossgCaseEvent.create({
      data: {
        caseId: plan.id,
        action,
        stage: to,
        comment,
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: `CASE_${action}`,
      entity: "Case",
      entityId: plan.id,
      before: { stage: from },
      after: { stage: to, ...note, ...(comment && { comment }) },
    });
    return tell(tx, actor, plan, to, message);
  });
}

/** Checks the drawing again and, unless it fails, moves the plan forward. */
async function sendOn(
  actor: OssgActor,
  plan: Plan,
  action: "SUBMITTED" | "APPROVED"
): Promise<CaseSent> {
  const from = plan.stage;
  const to = nextStage(plan.service, from)!;
  if (!plan.planNumber && plan.service === "REVOCATION") {
    throw invalid("planNumber", "Enter the plan number first.");
  }
  if (!plan.nameOnPlan.trim()) {
    throw invalid(
      "nameOnPlan",
      "The name on the plan has not been read from the PDF. Type it in first."
    );
  }
  const cad = await prisma.ossgDocument.count({
    where: { caseId: plan.id, kind: "CAD" },
  });
  // Checked again now: the files or coordinates may have changed.
  const verification = cad ? await verifyNewest(plan) : null;
  if (!verification) {
    throw invalid("file", "Upload the CAD file and the PDF first.");
  }
  if (verification.status === "FAILED") {
    return { sent: false, verification, nobodyAssigned: false };
  }
  const nobodyAssigned = await move(
    actor,
    plan,
    { from, to, action, note: { verification: verification.status } },
    (label) => planWaitingMessage(plan.id, label, nameOf(actor), plan.service)
  );
  return { sent: true, verification, nobodyAssigned };
}

/** The first officer sends the plan on. */
export async function submitPlan(
  actor: OssgActor,
  caseId: string,
  version: number
): Promise<CaseSent> {
  const { plan } = await held(
    actor,
    caseId,
    version,
    (service, stage) => stage === FLOWS[service][0]
  );
  return sendOn(actor, plan, "SUBMITTED");
}

/** An officer between the first and the Surveyor General approves. */
export async function approvePlan(
  actor: OssgActor,
  caseId: string,
  version: number
): Promise<CaseSent> {
  const { plan } = await held(actor, caseId, version, (service, stage) =>
    FLOWS[service].slice(1, -2).includes(stage)
  );
  return sendOn(actor, plan, "APPROVED");
}

export async function returnCase(
  actor: OssgActor,
  caseId: string,
  input: { version: number; to: CaseStage; comment: string }
): Promise<{ nobodyAssigned: boolean }> {
  const { plan, stage } = await held(
    actor,
    caseId,
    input.version,
    (service, at) => returnTargets(service, at).length > 0
  );
  if (!returnTargets(plan.service, stage).includes(input.to)) {
    throw invalid("to", "A plan cannot be returned there from here.");
  }
  const nobodyAssigned = await move(
    actor,
    plan,
    { from: stage, to: input.to, action: "RETURNED", comment: input.comment },
    (label) =>
      planReturnedMessage(
        plan.id,
        label,
        nameOf(actor),
        input.comment,
        plan.service
      )
  );
  return { nobodyAssigned };
}
