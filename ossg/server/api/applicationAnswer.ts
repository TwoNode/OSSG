import { getClientIp, validateBody } from "@/ossg/host/http";
import { ok } from "@/ossg/server/withOssg";
import { withSurveyor } from "@/ossg/server/surveyorRoute";
import { answerQuery } from "@/ossg/server/services/applicationService";
import { answerSchema } from "./applicationSchemas";

export const POST = withSurveyor(
  async (req, { userId }, { params }) => {
    const { applicationId } = await params;
    const answer = await validateBody(req, answerSchema);
    return ok(
      await answerQuery(userId, applicationId, answer, getClientIp(req))
    );
  },
  { mutates: true }
);
