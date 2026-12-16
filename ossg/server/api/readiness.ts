import { ok, withOssg } from "@/ossg/server/withOssg";
import { getReadiness } from "@/ossg/server/services/settingsService";

/** For the header's reminder: only the list, without every setting. */
export const GET = withOssg(async () => ok(await getReadiness()), {
  superAdmin: true,
});
