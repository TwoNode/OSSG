import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  createClearance,
  listClearances,
} from "@/ossg/server/services/clearanceService";
import { surveyorSchema } from "./clearanceSchemas";
import { pageOf, searchOf } from "./schemas";

export const GET = withOssg(
  async (req, { actor }) => {
    const params = req.nextUrl.searchParams;
    const status = ["DRAFT", "APPROVED"].find(
      (s) => s === params.get("status")
    );
    return ok(
      await listClearances(actor, pageOf(params), {
        q: searchOf(params),
        status: status as "DRAFT" | "APPROVED" | undefined,
      })
    );
  },
  { roles: ["CLEARANCE_OFFICER"] }
);

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await createClearance(actor, await validateBody(req, surveyorSchema))),
  { roles: ["CLEARANCE_OFFICER"] }
);
