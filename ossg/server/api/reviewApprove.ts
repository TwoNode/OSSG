import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { approveApplication } from "@/ossg/server/services/applicationReview";
import { withChoices } from "./caseSchemas";
import { versionSchema } from "./applicationSchemas";

export const POST = withOssg(async (req, { actor }, { params }) => {
  const { applicationId } = await params;
  const input = await validateBody(req, versionSchema);
  return withChoices(async () =>
    ok(await approveApplication(actor, applicationId, input))
  );
});
