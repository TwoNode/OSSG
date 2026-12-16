import { z } from "zod";
import { CASE_ROLES } from "@/ossg/domain/cases";
import { DOCUMENT_KINDS } from "@/ossg/domain/documents";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { startUpload } from "@/ossg/server/services/documentService";

const schema = z
  .object({
    kind: z.enum(DOCUMENT_KINDS),
    fileName: z.string().min(1).max(200),
    size: z.number().int().min(0),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) =>
    ok(
      await startUpload(
        actor,
        (await params).caseId,
        await validateBody(req, schema)
      )
    ),
  { roles: CASE_ROLES }
);
