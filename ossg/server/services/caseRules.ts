/** Who may act on a plan now, and the errors said when they may not. */
import { prisma, type Prisma } from "@/ossg/host/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/ossg/host/http";
import {
  mayOpen,
  STAGE_ROLES,
  UPLOAD_STAGES,
  type CaseStage,
} from "@/ossg/domain/cases";
import { AREA_ROLES } from "@/ossg/domain/roles";
import type { OssgActor } from "@/ossg/server/withOssg";
import { officerFor } from "@/ossg/server/services/caseAccess";

export const nameOf = (actor: OssgActor) =>
  `${actor.firstName} ${actor.lastName}`.trim();

export const invalid = (field: string, message: string) =>
  new ValidationError({ [field]: [message] }, message);

export const changedElsewhere = () =>
  new ConflictError("Someone else changed this plan. Reload and try again.");

type CasePlace = { stage: CaseStage; areaId: string };

/** Whether this officer holds the plan now: the right stage, role and area. */
export async function holds(
  db: Prisma.TransactionClient,
  actor: OssgActor,
  plan: CasePlace,
  stage: CaseStage
): Promise<boolean> {
  const role = STAGE_ROLES[stage];
  if (plan.stage !== stage || !role || !actor.roles.includes(role)) {
    return false;
  }
  // The Director Cadastral and the Surveyor General have no area.
  return (
    !AREA_ROLES.includes(role) ||
    (await officerFor(db, role, plan.areaId)) === actor.id
  );
}

export async function findCase(
  caseId: string,
  db: Prisma.TransactionClient = prisma
) {
  const found = await db.ossgCase.findUnique({ where: { id: caseId } });
  if (!found) throw new NotFoundError("Plan");
  return found;
}

/** The plan, if this officer's roles open its service. */
export async function findReadable(actor: OssgActor, caseId: string) {
  const plan = await findCase(caseId);
  if (!mayOpen(actor.roles, plan.service)) throw new ForbiddenError();
  return plan;
}

/** The plan, if this officer may put files on it now. */
export async function findForUpload(actor: OssgActor, caseId: string) {
  const plan = await findCase(caseId);
  if (
    !UPLOAD_STAGES[plan.service].includes(plan.stage) ||
    !(await holds(prisma, actor, plan, plan.stage))
  ) {
    throw new ConflictError("This plan is not with you.");
  }
  return plan;
}
