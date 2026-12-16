import { ok, withOssg } from "@/ossg/server/withOssg";
import { listPlanNumbers } from "@/ossg/server/services/registerViews";
import { pageOf } from "@/ossg/server/api/schemas";

export const GET = withOssg(async (req) => {
  const params = req.nextUrl.searchParams;
  return ok(
    await listPlanNumbers({
      q: params.get("q") ?? undefined,
      page: pageOf(params),
    })
  );
});
