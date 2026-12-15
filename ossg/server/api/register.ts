import { ok, withOssg } from "@/ossg/server/withOssg";
import { registerSummary } from "@/ossg/server/services/registerViews";

/** Every signed-in officer may read the register. */
export const GET = withOssg(async () => ok(await registerSummary()));
