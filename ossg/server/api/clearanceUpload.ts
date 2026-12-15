import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { startClearanceUpload } from "@/ossg/server/services/clearanceFileService";
import { fileSchema } from "./clearanceSchemas";

const schema = z
  .object({ ...fileSchema, size: z.number().int().min(0) })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const { clearanceId } = await params;
    const input = await validateBody(req, schema);
    return ok(await startClearanceUpload(actor, clearanceId, input));
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
