import { ok, withOssg } from "@/ossg/server/withOssg";
import { listNotifications } from "@/ossg/server/services/notificationService";
import { pageOf } from "@/ossg/server/api/schemas";

/** Every officer, and only their own. `?q=` keeps the ones that hold that text. */
export const GET = withOssg(async (req, { actor }) => {
  const params = req.nextUrl.searchParams;
  return ok(
    await listNotifications(actor.id, pageOf(params), params.get("q") ?? "")
  );
});
