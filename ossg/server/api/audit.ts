import { ok, withOssg } from "@/ossg/server/withOssg";
import { listAudit } from "@/ossg/server/services/auditService";
import { pageOf } from "@/ossg/server/api/schemas";

export const GET = withOssg(
  async (req) => ok(await listAudit(pageOf(req.nextUrl.searchParams))),
  { superAdmin: true }
);
