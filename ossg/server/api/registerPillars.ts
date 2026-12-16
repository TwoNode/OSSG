import { OSSG_SERIES } from "@/ossg/domain/numbering";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { listPillars } from "@/ossg/server/services/registerViews";
import { pageOf } from "@/ossg/server/api/schemas";

export const GET = withOssg(async (req) => {
  const params = req.nextUrl.searchParams;
  return ok(
    await listPillars({
      q: params.get("q") ?? undefined,
      series: OSSG_SERIES.find((s) => s === params.get("series")),
      page: pageOf(params),
    })
  );
});
