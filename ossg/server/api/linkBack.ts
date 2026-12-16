import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok } from "@/ossg/server/withOssg";
import { withSurveyor } from "@/ossg/server/surveyorRoute";
import { linkSurfboardPlan } from "@/ossg/server/services/linkBackService";

const schema = z.object({ planId: z.string().min(1).max(100) });

/** Surfboard asks whether a plan its surveyor added is one the Office cleared directly. */
export const POST = withSurveyor(
  async (req, { userId }) => {
    const { planId } = await validateBody(req, schema);
    return ok(await linkSurfboardPlan(userId, planId));
  },
  { mutates: true }
);
