import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { addPlan } from "@/ossg/server/services/clearanceService";
import { planSchema } from "./clearanceSchemas";

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const { clearanceId } = await params;
    const input = await validateBody(req, planSchema);
    return ok(await addPlan(actor, clearanceId, input));
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
