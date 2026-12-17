import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { changeNameOnPlan } from "@/ossg/server/services/planName";
import { versionField } from "./revocationSchemas";

const schema = z
  .object({
    nameOnPlan: z.string().trim().min(1).max(200),
    version: versionField,
  })
  .strict();

export const PUT = withOssg(
  async (req, { actor }, { params }) => {
    const input = await validateBody(req, schema);
    return ok(await changeNameOnPlan(actor, (await params).caseId, input));
  },
  { roles: ["ZONAL_OFFICER"] }
);
