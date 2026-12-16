import { ok, withOssg } from "@/ossg/server/withOssg";
import { applicationMap } from "@/ossg/server/services/applicationReview";

export const GET = withOssg(async (_req, { actor }) =>
  ok(await applicationMap(actor))
);
