import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { changeTable } from "@/ossg/server/services/revocationService";
import { crsField, rowsField, versionField } from "./revocationSchemas";

const schema = z
  .object({
    crs: crsField,
    rows: rowsField,
    version: versionField,
    confirmed: z.literal(true, { message: "Confirm the table first." }),
  })
  .strict();

export const PUT = withOssg(
  async (req, { actor }, { params }) => {
    const { confirmed: _, ...input } = await validateBody(req, schema);
    return ok(await changeTable(actor, (await params).caseId, input));
  },
  { roles: ["REVOCATION_OFFICER_1"] }
);
