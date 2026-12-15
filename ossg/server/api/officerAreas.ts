import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { setOfficerAreas } from "@/ossg/server/services/officerService";
import { OSSG_ROLES } from "@/ossg/domain/roles";

const schema = z.object({
  role: z.enum(OSSG_ROLES),
  areaIds: z.array(z.string().uuid()).max(500),
});

export const PUT = withOssg(
  async (req, { actor }, { params }) => {
    const { officerId } = await params;
    const { role, areaIds } = await validateBody(req, schema);
    return ok(await setOfficerAreas(actor, officerId, role, areaIds));
  },
  { superAdmin: true }
);
