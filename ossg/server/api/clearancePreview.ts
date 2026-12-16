import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { previewPlan } from "@/ossg/server/services/clearanceService";
import { planSchema } from "./clearanceSchemas";

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await previewPlan(actor, await validateBody(req, planSchema))),
  { roles: ["CLEARANCE_OFFICER"] }
);
