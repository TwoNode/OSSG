import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  reviewQueue,
  type ReviewView,
} from "@/ossg/server/services/applicationReview";
import { pageOf, searchOf } from "./schemas";

const VIEWS: ReviewView[] = ["waiting", "queried", "approved", "closed"];

// No role here: the Super Admin reads it too. The service decides.
export const GET = withOssg(async (req, { actor }) => {
  const asked = req.nextUrl.searchParams.get("view") as ReviewView;
  return ok(
    await reviewQueue(
      actor,
      VIEWS.includes(asked) ? asked : "waiting",
      pageOf(req.nextUrl.searchParams),
      searchOf(req.nextUrl.searchParams)
    )
  );
});
