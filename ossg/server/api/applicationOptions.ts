import { ok } from "@/ossg/server/withOssg";
import { withSurveyor } from "@/ossg/server/surveyorRoute";
import { applyOptions } from "@/ossg/server/services/applicationService";

export const GET = withSurveyor(async (req, { userId }) =>
  ok(await applyOptions(userId, req.nextUrl.searchParams.get("search") ?? ""))
);
