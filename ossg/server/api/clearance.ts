import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  discardClearance,
  getClearance,
  updateSurveyor,
} from "@/ossg/server/services/clearanceService";
import { surveyorSchema } from "./clearanceSchemas";

// No role here: the Super Admin reads approved ones. The service decides.
export const GET = withOssg(async (_req, { actor }, { params }) =>
  ok(await getClearance(actor, (await params).clearanceId))
);

export const PATCH = withOssg(
  async (req, { actor }, { params }) => {
    const { clearanceId } = await params;
    const details = await validateBody(req, surveyorSchema);
    await updateSurveyor(actor, clearanceId, details);
    return ok(null);
  },
  { roles: ["CLEARANCE_OFFICER"] }
);

export const DELETE = withOssg(
  async (_req, { actor }, { params }) => {
    await discardClearance(actor, (await params).clearanceId);
    return ok(null);
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
