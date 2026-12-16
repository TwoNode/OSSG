import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { previewTable } from "@/ossg/server/services/revocationService";
import { crsField, rowsField } from "./revocationSchemas";

const schema = z
  .object({
    crs: crsField,
    text: z.string().max(40_000).optional(),
    useAi: z.boolean().optional(),
    rows: rowsField.optional(),
    caseId: z.string().max(40).optional(),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await previewTable(actor, await validateBody(req, schema))),
  { roles: ["REVOCATION_OFFICER_1"] }
);
