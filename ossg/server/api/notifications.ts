import { ok, withOssg } from "@/ossg/server/withOssg";
import { listNotifications } from "@/ossg/server/services/notificationService";
import { pageOf } from "@/ossg/server/api/schemas";

/** Every officer, and only their own. */
export const GET = withOssg(async (req, { actor }) =>
  ok(await listNotifications(actor.id, pageOf(req.nextUrl.searchParams)))
);
