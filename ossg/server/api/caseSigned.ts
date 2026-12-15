import { CASE_ROLES } from "@/ossg/domain/cases";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { signedLink } from "@/ossg/server/services/signingService";

/** Which of them may download depends on the service (`DOWNLOAD_ROLES`). */
export const GET = withOssg(
  async (_req, { actor }, { params }) =>
    ok(await signedLink(actor, (await params).caseId)),
  { roles: CASE_ROLES }
);
