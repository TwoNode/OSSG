import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { createRevocation } from "@/ossg/server/services/revocationService";
import { crsField, planNumberField, rowsField } from "./revocationSchemas";

const schema = z
  .object({
    crs: crsField,
    rows: rowsField,
    nameOnPlan: z.string().trim().max(200).optional(),
    location: z.string().trim().max(300).optional(),
    planNumber: planNumberField.optional(),
    /** The officer has read the table and says it is right. */
    confirmed: z.literal(true, { message: "Confirm the table first." }),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }) => {
    const { confirmed: _, ...input } = await validateBody(req, schema);
    return ok(await createRevocation(actor, input));
  },
  { roles: ["REVOCATION_OFFICER_1"] }
);
