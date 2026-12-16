import { validateBody } from "@/ossg/host/http";
import { ok } from "@/ossg/server/withOssg";
import { withSurveyor } from "@/ossg/server/surveyorRoute";
import { previewApplication } from "@/ossg/server/services/applicationService";
import { applicationSchema } from "./applicationSchemas";

export const POST = withSurveyor(
  async (req, { userId }) =>
    ok(
      await previewApplication(
        userId,
        await validateBody(req, applicationSchema)
      )
    ),
  { mutates: true }
);
