import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { approveClearance } from "@/ossg/server/services/clearanceApproval";

const schema = z.object({ version: z.number().int().min(1) }).strict();

export const POST = withOssg(
  async (req, { actor }, { params }) => {
    const { clearanceId } = await params;
    const { version } = await validateBody(req, schema);
    return ok(await approveClearance(actor, clearanceId, version));
  },
  { roles: ["CLEARANCE_OFFICER"] }
);
