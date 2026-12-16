import { prisma } from "@/ossg/host/db";
import { ok, withOssg } from "@/ossg/server/withOssg";

/** The signed-in officer, with the areas they cover. */
export const GET = withOssg(async (_req, { actor }) => {
  const areas = await prisma.ossgOfficerArea.findMany({
    where: { officerId: actor.id },
    select: {
      role: true,
      area: { select: { id: true, name: true, level: true } },
    },
  });
  const { ip: _ip, ...officer } = actor;
  return ok({ ...officer, areas });
});
