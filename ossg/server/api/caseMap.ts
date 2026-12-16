import { CASE_ROLES, mayOpen } from "@/ossg/domain/cases";
import { ForbiddenError } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { caseMap } from "@/ossg/server/services/mapService";
import { serviceOf } from "./schemas";

export const GET = withOssg(
  async (req, { actor }) => {
    const service = serviceOf(req.nextUrl.searchParams);
    if (!mayOpen(actor.roles, service)) throw new ForbiddenError();
    return ok(await caseMap(service));
  },
  { roles: CASE_ROLES }
);
