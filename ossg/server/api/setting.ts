import { NotFoundError, validateBody } from "@/ossg/host/http";
import { z } from "zod";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { updateSetting } from "@/ossg/server/services/settingsService";
import { isOssgSettingKey } from "@/ossg/domain/settings";

const schema = z.object({
  value: z.unknown(),
  expectedVersion: z.number().int().min(0),
});

export const PUT = withOssg(
  async (req, { actor }, { params }) => {
    const { key } = await params;
    if (!isOssgSettingKey(key)) throw new NotFoundError("Setting");
    const { value, expectedVersion } = await validateBody(req, schema);
    return ok(await updateSetting(actor, key, value, expectedVersion));
  },
  { superAdmin: true }
);
