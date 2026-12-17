import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { signPlan } from "@/ossg/server/services/signingService";

const schema = z
  .object({
    version: z.number().int().min(1),
    // Needed only while the setting asks for it; the service says so if it is missing.
    password: z.string().min(1).max(200).optional(),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const input = await validateBody(req, schema);
    return ok(await signPlan(actor, (await params).caseId, input));
  },
  { roles: ["SURVEYOR_GENERAL"] }
);
