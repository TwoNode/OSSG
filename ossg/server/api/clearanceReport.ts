import { ok, withOssg } from "@/ossg/server/withOssg";
import { clearanceReport } from "@/ossg/server/services/clearanceService";
import { pageOf } from "./schemas";

export const GET = withOssg(
  async (req) => ok(await clearanceReport(pageOf(req.nextUrl.searchParams))),
  { superAdmin: true }
);
