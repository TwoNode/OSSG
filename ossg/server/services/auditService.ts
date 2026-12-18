import { prisma, type Prisma } from "@/ossg/host/db";
import type { OssgActor } from "@/ossg/server/withOssg";
import { auditNarrowing } from "@/ossg/server/services/listFilters";

type Tx = Prisma.TransactionClient;

export type AuditEntry = {
  action: string;
  entity: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
};

const json = (value: unknown) =>
  value === undefined
    ? undefined
    : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue);

/** Always called inside the transaction that makes the change, so neither can exist without the other. */
export async function writeAudit(
  tx: Tx,
  actor: Pick<OssgActor, "id" | "email" | "roles" | "isSuperAdmin" | "ip">,
  entry: AuditEntry
): Promise<void> {
  await tx.ossgAuditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      actorRoles: actor.isSuperAdmin
        ? ["SUPER_ADMIN", ...actor.roles]
        : actor.roles,
      ip: actor.ip,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      before: json(entry.before),
      after: json(entry.after),
    },
  });
}

export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(
  page: number,
  filter: { q?: string; entity?: string } = {}
) {
  const where: Prisma.OssgAuditLogWhereInput = {
    AND: auditNarrowing(filter),
  };
  const [rows, total, kinds] = await Promise.all([
    prisma.ossgAuditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
    }),
    prisma.ossgAuditLog.count({ where }),
    // What the entity filter can offer: every kind of record the log holds.
    prisma.ossgAuditLog.findMany({
      distinct: ["entity"],
      select: { entity: true },
      orderBy: { entity: "asc" },
    }),
  ]);
  return {
    rows,
    total,
    page,
    pageSize: AUDIT_PAGE_SIZE,
    entities: kinds.map((k) => k.entity),
  };
}
