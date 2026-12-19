import { ok, withOssg } from "@/ossg/server/withOssg";
import { listAudit } from "@/ossg/server/services/auditService";
import { pageOf, searchOf } from "@/ossg/server/api/schemas";

export const GET = withOssg(
  async (req) => {
    const params = req.nextUrl.searchParams;
    return ok(
      await listAudit(pageOf(params), {
        q: searchOf(params),
        entity: params.get("entity") ?? undefined,
      })
    );
  },
  { superAdmin: true }
);
