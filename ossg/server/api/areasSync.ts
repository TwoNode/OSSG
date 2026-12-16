import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { syncAreas } from "@/ossg/server/services/areaService";

const schema = z.object({ state: z.string().trim().min(1).max(60) });

export const POST = withOssg(
  async (req, { actor }) => {
    const { state } = await validateBody(req, schema);
    return ok(await syncAreas(actor, state));
  },
  { superAdmin: true }
);
