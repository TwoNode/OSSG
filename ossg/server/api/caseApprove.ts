import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { approvePlan } from "@/ossg/server/services/stageService";

const schema = z.object({ version: z.number().int().min(1) }).strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const { version } = await validateBody(req, schema);
    return ok(await approvePlan(actor, (await params).caseId, version));
  },
  {
    roles: [
      "ZONAL_SURVEY_OFFICER",
      "EXAMINATION_OFFICER",
      "REVOCATION_OFFICER_2",
      "DIRECTOR_CADASTRAL",
    ],
  }
);
