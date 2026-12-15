import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { changeCoordinates } from "@/ossg/server/services/caseService";
import { coordinateFields, withChoices } from "./caseSchemas";

const schema = z
  .object({ ...coordinateFields, version: z.number().int().min(1) })
  .strict();

export const PUT = withOssg(
  async (req, { actor }, { params }) => {
    const { caseId } = await params;
    const input = await validateBody(req, schema);
    return withChoices(async () =>
      ok(await changeCoordinates(actor, caseId, input))
    );
  },
  { roles: ["ZONAL_OFFICER"] }
);
