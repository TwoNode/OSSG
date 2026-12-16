import { ok } from "@/ossg/server/withOssg";
import { withSurveyor } from "@/ossg/server/surveyorRoute";
import { getMine } from "@/ossg/server/services/applicationService";

export const GET = withSurveyor(async (_req, { userId }, { params }) =>
  ok(await getMine(userId, (await params).applicationId))
);
