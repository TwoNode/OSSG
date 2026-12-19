import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { CASE_STAGES } from "@/ossg/domain/cases";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { returnCase } from "@/ossg/server/services/stageService";

const schema = z
  .object({
    version: z.number().int().min(1),
    to: z.enum(CASE_STAGES),
    comment: z.string().trim().min(1, "Say why it is returned").max(1000),
  })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const input = await validateBody(req, schema);
    return ok(await returnCase(actor, (await params).caseId, input));
  },
  {
    roles: [
      "ZONAL_SURVEY_OFFICER",
      "EXAMINATION_OFFICER",
      "REVOCATION_OFFICER_2",
      "DIRECTOR_CADASTRAL",
      "SURVEYOR_GENERAL",
    ],
  }
);
