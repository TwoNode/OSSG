import { ok, withOssg } from "@/ossg/server/withOssg";
import { removePlan } from "@/ossg/server/services/clearanceService";

export const DELETE = withOssg(
  async (_req, { actor }, { params }) => {
    const { clearanceId, planId } = await params;
    await removePlan(actor, clearanceId, planId);
    return ok(null);
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
