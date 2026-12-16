import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  getAllSettings,
  getReadiness,
} from "@/ossg/server/services/settingsService";

export const GET = withOssg(
  async () => {
    const [settings, readiness] = await Promise.all([
      getAllSettings(),
      getReadiness(),
    ]);
    return ok({ settings, readiness });
  },
  { superAdmin: true }
);
