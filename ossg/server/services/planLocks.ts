/**
 * What a Clearance application does to a Surfboard plan: submitted plans and the
 * Layout Plan are locked, and a cleared plan keeps its numbers and shape.
 * Surfboard enforces this on its own write paths from the hold it keeps; this
 * file says which lock a plan has, for the apply screen.
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import { strongestLock, type LockKind } from "@/ossg/domain/surfboardClearance";

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * A Surfboard plan has a Clearance of its own when it is in an application that
 * is under way or approved, or when a plan cleared by the direct route was
 * linked to it (ossg/docs/link-back.md): that one is done, and counts the same.
 */
const inApplicationOrLinked: Prisma.OssgClearanceWhereInput = {
  OR: [
    {
      source: "SURFBOARD",
      status: { in: ["SUBMITTED", "QUERIED", "APPROVED"] },
    },
    { source: "DIRECT", status: "APPROVED" },
  ],
};

const named = (snapshot: unknown): string | null => {
  const number = (snapshot as { planNumber?: unknown } | null)?.planNumber;
  return typeof number === "string" && number ? number : null;
};

/** The lock on each plan that has one, with the number to name it by. */
export async function lockKinds(
  planIds: string[],
  db: Db = prisma
): Promise<Map<string, { kind: LockKind; number: string }>> {
  if (planIds.length === 0) return new Map();
  const [inApplication, asLayout] = await Promise.all([
    db.ossgClearancePlan.findMany({
      where: {
        surfboardPlanId: { in: planIds },
        clearance: inApplicationOrLinked,
      },
      select: {
        surfboardPlanId: true,
        planNumber: true,
        snapshot: true,
        clearance: { select: { status: true } },
      },
    }),
    db.ossgClearance.findMany({
      where: {
        layoutPlanId: { in: planIds },
        source: "SURFBOARD",
        status: { in: ["SUBMITTED", "QUERIED"] },
      },
      select: { layoutPlanId: true, layoutSnapshot: true },
    }),
  ]);

  const kinds = new Map<string, { kinds: LockKind[]; number: string }>();
  const add = (id: string | null, kind: LockKind, number: string | null) => {
    if (!id) return;
    const held = kinds.get(id) ?? { kinds: [], number: "This plan" };
    held.kinds.push(kind);
    if (number) held.number = number;
    kinds.set(id, held);
  };
  for (const row of inApplication) {
    add(
      row.surfboardPlanId,
      row.clearance.status === "APPROVED"
        ? "CLEARED"
        : row.clearance.status === "QUERIED"
          ? "QUERIED"
          : "SUBMITTED",
      row.planNumber ?? named(row.snapshot)
    );
  }
  for (const row of asLayout) {
    add(row.layoutPlanId, "LAYOUT", named(row.layoutSnapshot));
  }
  return new Map(
    [...kinds].map(([id, { kinds, number }]) => [
      id,
      { kind: strongestLock(kinds)!, number },
    ])
  );
}

/** Whether each plan has an application of its own: under way, or approved. `except` leaves out the one being worked on. */
export async function clearanceOfPlans(
  planIds: string[],
  except?: string,
  db: Db = prisma
): Promise<Map<string, "OPEN" | "DONE">> {
  const rows = await db.ossgClearancePlan.findMany({
    where: {
      surfboardPlanId: { in: planIds },
      clearance: {
        ...inApplicationOrLinked,
        ...(except ? { id: { not: except } } : {}),
      },
    },
    select: { surfboardPlanId: true, clearance: { select: { status: true } } },
  });
  return new Map(
    rows.map((r) => [
      r.surfboardPlanId!,
      r.clearance.status === "APPROVED" ? "DONE" : "OPEN",
    ])
  );
}
