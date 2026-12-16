import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { finishClearanceUpload } from "@/ossg/server/services/clearanceFileService";
import { fileSchema } from "./clearanceSchemas";

const schema = z
  .object({ ...fileSchema, uploadKey: z.string().min(1).max(300) })
  .strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const { clearanceId } = await params;
    const input = await validateBody(req, schema);
    return ok(await finishClearanceUpload(actor, clearanceId, input));
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
