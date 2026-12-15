import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { setAbbreviation } from "@/ossg/server/services/areaService";

const schema = z.object({ abbreviation: z.string().max(20).nullable() });

export const PATCH = withOssg(
  async (req, { actor }, { params }) => {
    const { areaId } = await params;
    const { abbreviation } = await validateBody(req, schema);
    return ok(await setAbbreviation(actor, areaId, abbreviation));
  },
  { superAdmin: true }
);
