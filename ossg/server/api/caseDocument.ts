import { CASE_ROLES } from "@/ossg/domain/cases";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { downloadLink } from "@/ossg/server/services/documentService";

/** Every officer of the plan's service may read its files. */
export const GET = withOssg(
  async (_req, { actor }, { params }) => {
    const { caseId, documentId } = await params;
    return ok(await downloadLink(actor, caseId, documentId));
  },
  { roles: CASE_ROLES }
);
