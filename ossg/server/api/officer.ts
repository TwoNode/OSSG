import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { updateOfficer } from "@/ossg/server/services/officerService";
import { officerFields } from "./schemas";

const changeSchema = z
  .object({ ...officerFields, isActive: z.boolean() })
  .partial()
  .strict();

export const PATCH = withOssg(
  async (req, { actor }, { params }) => {
    const { officerId } = await params;
    const change = await validateBody(req, changeSchema);
    return ok(await updateOfficer(actor, officerId, change));
  },
  { superAdmin: true }
);
