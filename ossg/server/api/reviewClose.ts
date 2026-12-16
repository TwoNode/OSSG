import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { closeApplication } from "@/ossg/server/services/applicationReview";
import { closeSchema } from "./applicationSchemas";

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const { applicationId } = await params;
    await closeApplication(
      actor,
      applicationId,
      await validateBody(req, closeSchema)
    );
    return ok(null);
  },
  { superAdmin: true }
);
