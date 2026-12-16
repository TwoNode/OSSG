import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  createClearance,
  listClearances,
} from "@/ossg/server/services/clearanceService";
import { surveyorSchema } from "./clearanceSchemas";
import { pageOf } from "./schemas";

export const GET = withOssg(
  async (req, { actor }) =>
    ok(await listClearances(actor, pageOf(req.nextUrl.searchParams))),
  { roles: ["CLEARANCE_OFFICER"] }
);

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await createClearance(actor, await validateBody(req, surveyorSchema))),
  { roles: ["CLEARANCE_OFFICER"] }
);
