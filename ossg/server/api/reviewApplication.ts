import { ok, withOssg } from "@/ossg/server/withOssg";
import { reviewDetail } from "@/ossg/server/services/applicationReview";

export const GET = withOssg(async (_req, { actor }, { params }) =>
  ok(await reviewDetail(actor, (await params).applicationId))
);
