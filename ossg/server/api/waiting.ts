import { ok, withOssg } from "@/ossg/server/withOssg";
import { waitingCounts } from "@/ossg/server/services/waitingService";

/** How many items wait for the signed-in officer. No role: each count is zero without its role. */
export const GET = withOssg(async (_req, { actor }) =>
  ok(await waitingCounts(actor))
);
