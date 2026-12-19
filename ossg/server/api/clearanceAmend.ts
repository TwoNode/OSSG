/**
 * Changing a plan after approval, and the name on a plan. One set of handlers
 * serves both routes: a direct Clearance (`/clearances/[clearanceId]`) and an
 * application from Surfboard (`/surfboard-clearance/[applicationId]`).
 */
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  amendPlan,
  previewAmend,
  setPlanName,
} from "@/ossg/server/services/clearanceAmend";
import { withChoices } from "./caseSchemas";
import { amendSchema, planNameSchema } from "./clearanceSchemas";

type Params = Promise<{
  clearanceId?: string;
  applicationId?: string;
  planId: string;
}>;

async function ids(params: Params) {
  const p = await params;
  return { id: (p.clearanceId ?? p.applicationId)!, planId: p.planId };
}

export const PREVIEW = withOssg(async (req, { actor }, { params }) => {
  const { id, planId } = await ids(params);
  const input = await validateBody(req, amendSchema);
  return ok(await previewAmend(actor, id, planId, input));
});

export const AMEND = withOssg(async (req, { actor }, { params }) => {
  const { id, planId } = await ids(params);
  const input = await validateBody(req, amendSchema);
  return withChoices(async () => ok(await amendPlan(actor, id, planId, input)));
});

export const NAME = withOssg(async (req, { actor }, { params }) => {
  const { id, planId } = await ids(params);
  const input = await validateBody(req, planNameSchema);
  await setPlanName(actor, id, planId, input.nameOnPlan);
  return ok(null);
});
