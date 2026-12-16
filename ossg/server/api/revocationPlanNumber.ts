import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { changePlanNumber } from "@/ossg/server/services/revocationService";
import { planNumberField, versionField } from "./revocationSchemas";

const schema = z
  .object({ planNumber: planNumberField, version: versionField })
  .strict();

export const PUT = withOssg(
  async (req, { actor }, { params }) => {
    const input = await validateBody(req, schema);
    return ok(await changePlanNumber(actor, (await params).caseId, input));
  },
  { roles: ["REVOCATION_OFFICER_1"] }
);
