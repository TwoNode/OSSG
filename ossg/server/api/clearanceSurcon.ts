import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { correctSurcon } from "@/ossg/server/services/clearanceService";
import { surconNumber } from "./clearanceSchemas";

const schema = z.object({ surconNumber }).strict();

export const POST = withOssg(async (req, { actor }, { params }) => {
  const { clearanceId } = await params;
  const input = await validateBody(req, schema);
  await correctSurcon(actor, clearanceId, input.surconNumber);
  return ok(null);
});
