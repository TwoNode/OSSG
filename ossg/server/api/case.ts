import { CASE_ROLES } from "@/ossg/domain/cases";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { getCase } from "@/ossg/server/services/caseService";

export const GET = withOssg(
  async (_req, { actor }, { params }) =>
    ok(await getCase(actor, (await params).caseId)),
  { roles: CASE_ROLES }
);
