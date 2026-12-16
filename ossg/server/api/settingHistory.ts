import { NotFoundError } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { getSettingHistory } from "@/ossg/server/services/settingsService";
import { isOssgSettingKey } from "@/ossg/domain/settings";

export const GET = withOssg(
  async (_req, _ctx, { params }) => {
    const { key } = await params;
    if (!isOssgSettingKey(key)) throw new NotFoundError("Setting");
    return ok(await getSettingHistory(key));
  },
  { superAdmin: true }
);
