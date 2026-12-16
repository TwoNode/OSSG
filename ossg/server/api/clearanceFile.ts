import { ok, withOssg } from "@/ossg/server/withOssg";
import { clearanceFileLink } from "@/ossg/server/services/clearanceFileService";

// No role here: the Super Admin downloads the receipt. The service decides.
export const GET = withOssg(async (_req, { actor }, { params }) => {
  const { clearanceId, fileId } = await params;
  return ok(await clearanceFileLink(actor, clearanceId, fileId));
});
