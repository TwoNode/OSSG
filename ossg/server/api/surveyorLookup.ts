import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { lookupSurveyor } from "@/ossg/server/services/clearanceService";
import { surconNumber } from "./clearanceSchemas";

const schema = z.object({ surconNumber }).strict();

export const POST = withOssg(
  async (req, { actor }) => {
    const input = await validateBody(req, schema);
    return ok(await lookupSurveyor(actor, input.surconNumber));
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
