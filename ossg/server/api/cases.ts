import { z } from "zod";
import { CASE_ROLES, CASE_STAGES } from "@/ossg/domain/cases";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { createCase, listCases } from "@/ossg/server/services/caseService";
import { coordinateFields, withChoices } from "./caseSchemas";
import { pageOf, searchOf, serviceOf } from "./schemas";

const newSchema = z
  .object({
    ...coordinateFields,
    nameOnPlan: z.string().trim().max(200).optional(),
    location: z.string().trim().max(300).optional(),
    values: z.record(z.string().max(40), z.string().max(40)).optional(),
  })
  .strict();

export const GET = withOssg(
  async (req, { actor }) => {
    const params = req.nextUrl.searchParams;
    const queue = params.get("queue") === "all" ? "all" : "waiting";
    const stage = CASE_STAGES.find((s) => s === params.get("stage"));
    return ok(
      await listCases(actor, queue, pageOf(params), serviceOf(params), {
        q: searchOf(params),
        stage,
      })
    );
  },
  { roles: CASE_ROLES }
);

export const POST = withOssg(
  async (req, { actor }) => {
    const input = await validateBody(req, newSchema);
    return withChoices(async () => ok(await createCase(actor, input)));
  },
  { roles: ["ZONAL_OFFICER"] }
);
