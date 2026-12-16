import { CASE_ROLES } from "@/ossg/domain/cases";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { findForUpload } from "@/ossg/server/services/caseRules";
import { verifyNewest } from "@/ossg/server/services/caseVerification";

export const POST = withOssg(
  async (_req, { actor }, { params }) =>
    ok(await verifyNewest(await findForUpload(actor, (await params).caseId))),
  { roles: CASE_ROLES }
);
