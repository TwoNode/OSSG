/** Who may read and change a direct Clearance. */
import { prisma, type Prisma } from "@/ossg/host/db";
import { ConflictError, ForbiddenError, NotFoundError } from "@/ossg/host/http";
import { mayClearDirectly } from "@/ossg/domain/clearance";
import type { OssgActor } from "@/ossg/server/withOssg";

/** Switched off, or not a Clearance Officer: no access at all. */
export function mustClearDirectly(actor: OssgActor) {
  if (!mayClearDirectly(actor)) throw new ForbiddenError();
}

export const changedDraft = () =>
  new ConflictError("This Clearance changed. Reload and try again.");

/**
 * The Clearance, if this officer may read it: their own draft, or any approved
 * one for a direct-route officer and the Super Admin.
 */
export async function findReadable(actor: OssgActor, id: string) {
  if (!actor.isSuperAdmin) mustClearDirectly(actor);
  const found = await prisma.ossgClearance.findUnique({
    where: { id },
    select: { id: true, status: true, createdById: true, source: true },
  });
  if (
    !found ||
    found.source !== "DIRECT" ||
    (found.status === "DRAFT" && found.createdById !== actor.id)
  ) {
    throw new NotFoundError("Clearance");
  }
  return found;
}

/** The draft, if it is this officer's own. */
export async function findDraft(
  actor: OssgActor,
  id: string,
  db: Prisma.TransactionClient = prisma
) {
  mustClearDirectly(actor);
  const found = await db.ossgClearance.findUnique({ where: { id } });
  if (!found || found.source !== "DIRECT" || found.createdById !== actor.id) {
    throw new NotFoundError("Clearance");
  }
  if (found.status !== "DRAFT") {
    throw new ConflictError("This Clearance is already approved.");
  }
  return found;
}

/** Marks a draft as changed, and refuses if it was approved meanwhile. */
export async function touchDraft(
  tx: Prisma.TransactionClient,
  id: string,
  data: Prisma.OssgClearanceUpdateManyMutationInput = {}
) {
  const changed = await tx.ossgClearance.updateMany({
    where: { id, status: "DRAFT", source: "DIRECT" },
    data: { ...data, version: { increment: 1 } },
  });
  if (changed.count === 0) throw changedDraft();
}
