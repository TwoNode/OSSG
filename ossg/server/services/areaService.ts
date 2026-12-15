import { prisma } from "@/ossg/host/db";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/ossg/host/http";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { areasFromRows } from "@/ossg/domain/areas";
import { boundaryRows } from "@/ossg/host/boundaries";

/** Loads a state's areas from the boundary layer. Running it again only adds what is new. */
export async function syncAreas(actor: OssgActor, stateName: string) {
  const rows = await boundaryRows(stateName);
  const areas = areasFromRows(rows);
  if (areas.length === 0) {
    throw new NotFoundError(`Boundary data for ${stateName}`);
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ossg-areas'))`;
      const existing = await tx.ossgAdminArea.findMany({
        select: { id: true, key: true },
      });
      const ids = new Map(existing.map((a) => [a.key, a.id]));
      const fresh = areas.filter((a) => !ids.has(a.key));
      for (const area of fresh) ids.set(area.key, crypto.randomUUID());

      const stateId = ids.get(areas.find((a) => a.level === "STATE")!.key)!;
      // Parents first: a child row refers to one that must already be there.
      for (const level of ["STATE", "LGA", "LCDA", "WARD"] as const) {
        const batch = fresh.filter((a) => a.level === level);
        if (batch.length === 0) continue;
        await tx.ossgAdminArea.createMany({
          data: batch.map((a) => ({
            id: ids.get(a.key)!,
            level: a.level,
            name: a.name,
            key: a.key,
            stateId,
            parentId: a.parentKey ? ids.get(a.parentKey)! : null,
          })),
        });
      }
      if (fresh.length > 0) {
        await writeAudit(tx, actor, {
          action: "AREAS_LOADED",
          entity: "AdminArea",
          entityId: stateId,
          after: { state: stateName, added: fresh.length },
        });
      }
      return { added: fresh.length, total: areas.length, stateId };
    },
    { timeout: 60_000 }
  );
}

export async function listAreas() {
  return prisma.ossgAdminArea.findMany({
    orderBy: [{ level: "asc" }, { name: "asc" }],
    select: {
      id: true,
      level: true,
      name: true,
      parentId: true,
      stateId: true,
      abbreviation: true,
    },
  });
}

/**
 * Sets the abbreviation plan numbers use. An LGA and an LCDA take the same place
 * in a number, so no two of them in one state may share one.
 */
export async function setAbbreviation(
  actor: OssgActor,
  areaId: string,
  abbreviation: string | null
) {
  const value = abbreviation?.trim().toUpperCase() || null;
  if (value && !/^[A-Z0-9]{1,6}$/.test(value)) {
    throw new ValidationError(
      { abbreviation: "Use 1 to 6 letters or digits" },
      "Use 1 to 6 letters or digits"
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ossg-areas'))`;
    const area = await tx.ossgAdminArea.findUnique({ where: { id: areaId } });
    if (!area) throw new NotFoundError("Area");

    if (value && area.level !== "STATE") {
      const clash = await tx.ossgAdminArea.findFirst({
        where: {
          id: { not: areaId },
          abbreviation: value,
          ...(area.level === "WARD"
            ? { parentId: area.parentId, level: "WARD" }
            : { stateId: area.stateId, level: { in: ["LGA", "LCDA"] } }),
        },
      });
      if (clash) {
        throw new ConflictError(`${value} is already used by ${clash.name}`);
      }
    }

    const updated = await tx.ossgAdminArea.update({
      where: { id: areaId },
      data: { abbreviation: value },
    });
    await writeAudit(tx, actor, {
      action: "ABBREVIATION_CHANGED",
      entity: "AdminArea",
      entityId: areaId,
      before: { name: area.name, abbreviation: area.abbreviation },
      after: { name: area.name, abbreviation: value },
    });
    return updated;
  });
}
