/** Which officer is responsible for a place, read from the assignments. */
import type { Prisma } from "@/ossg/host/db";
import { responsibleOfficer } from "@/ossg/domain/cases";
import type { OssgRoleName } from "@/ossg/domain/roles";

type Db = Prisma.TransactionClient;

async function tree(db: Db, role: OssgRoleName) {
  const [areas, assignments] = await Promise.all([
    db.ossgAdminArea.findMany({ select: { id: true, parentId: true } }),
    db.ossgOfficerArea.findMany({
      where: { role, officer: { isActive: true } },
      select: { areaId: true, officerId: true },
    }),
  ]);
  return {
    parentOf: new Map(areas.map((a) => [a.id, a.parentId])),
    assigned: new Map(assignments.map((a) => [a.areaId, a.officerId])),
  };
}

export async function officerFor(db: Db, role: OssgRoleName, areaId: string) {
  const { parentOf, assigned } = await tree(db, role);
  return responsibleOfficer(areaId, parentOf, assigned);
}

/** Every area an officer is responsible for in a role. */
export async function areasOf(db: Db, role: OssgRoleName, officerId: string) {
  const { parentOf, assigned } = await tree(db, role);
  return [...parentOf.keys()].filter(
    (areaId) => responsibleOfficer(areaId, parentOf, assigned) === officerId
  );
}
