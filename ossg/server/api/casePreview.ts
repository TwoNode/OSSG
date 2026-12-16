import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { previewCase } from "@/ossg/server/services/caseService";
import { coordinateFields } from "./caseSchemas";

const schema = z.object(coordinateFields).strict();

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await previewCase(actor, await validateBody(req, schema))),
  { roles: ["ZONAL_OFFICER"] }
);
