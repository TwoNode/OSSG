import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { signPlan } from "@/ossg/server/services/signingService";

const schema = z
  .object({
    version: z.number().int().min(1),
    password: z.string().min(1).max(200),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const input = await validateBody(req, schema);
    return ok(await signPlan(actor, (await params).caseId, input));
  },
  { roles: ["SURVEYOR_GENERAL"] }
);
