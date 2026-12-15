import { RateLimitError, consumeRateLimit } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { resendInvite } from "@/ossg/server/services/officerService";

export const POST = withOssg(
  async (_req, { actor }, { params }) => {
    const { officerId } = await params;
    if (!(await consumeRateLimit(`ossg-invite:${officerId}`))) {
      throw new RateLimitError();
    }
    return ok(await resendInvite(actor, officerId));
  },
  { superAdmin: true }
);
