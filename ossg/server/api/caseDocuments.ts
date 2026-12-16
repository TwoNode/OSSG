import { z } from "zod";
import { CASE_ROLES } from "@/ossg/domain/cases";
import { DOCUMENT_KINDS } from "@/ossg/domain/documents";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { finishUpload } from "@/ossg/server/services/documentService";

const schema = z
  .object({
    kind: z.enum(DOCUMENT_KINDS),
    fileName: z.string().min(1).max(200),
    uploadKey: z.string().min(1).max(300),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) =>
    ok(
      await finishUpload(
        actor,
        (await params).caseId,
        await validateBody(req, schema)
      )
    ),
  { roles: CASE_ROLES }
);
