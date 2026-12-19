import { CASE_ROLES } from "@/ossg/domain/cases";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { downloadLink } from "@/ossg/server/services/documentService";

/** Every officer of the plan's service may read its files. */
export const GET = withOssg(
  async (req, { actor }, { params }) => {
    const { caseId, documentId } = await params;
    // ?view=1 opens a PDF in the browser; without it the file is saved.
    const inline = req.nextUrl.searchParams.get("view") === "1";
    return ok(await downloadLink(actor, caseId, documentId, inline));
  },
  { roles: CASE_ROLES }
);
