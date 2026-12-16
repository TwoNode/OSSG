import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { raiseQuery } from "@/ossg/server/services/applicationReview";
import { querySchema } from "./applicationSchemas";

export const POST = withOssg(async (req, { actor }, { params }) => {
  const { applicationId } = await params;
  await raiseQuery(actor, applicationId, await validateBody(req, querySchema));
  return ok(null);
});
