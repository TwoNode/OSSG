import { getClientIp, validateBody } from "@/ossg/host/http";
import { ok } from "@/ossg/server/withOssg";
import { withSurveyor } from "@/ossg/server/surveyorRoute";
import {
  listMine,
  submitApplication,
} from "@/ossg/server/services/applicationService";
import { pageOf } from "./schemas";
import { submitSchema } from "./applicationSchemas";

export const GET = withSurveyor(async (req, { userId }) =>
  ok(await listMine(userId, pageOf(req.nextUrl.searchParams)))
);

export const POST = withSurveyor(
  async (req, { userId }) => {
    const { application, receipts } = await validateBody(req, submitSchema);
    return ok(
      await submitApplication(userId, application, receipts, getClientIp(req))
    );
  },
  { mutates: true }
);
