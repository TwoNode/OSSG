import { listBoundaryStates } from "@/ossg/host/boundaries";
import { listAreas } from "@/ossg/server/services/areaService";
import { ok, withOssg } from "@/ossg/server/withOssg";

export const GET = withOssg(
  async () => {
    const [areas, states] = await Promise.all([
      listAreas(),
      listBoundaryStates(),
    ]);
    return ok({ areas, states });
  },
  { superAdmin: true }
);
