import { ok, withOssg } from "@/ossg/server/withOssg";
import { retireSignature } from "@/ossg/server/services/signatureService";

/** Retires a signature. It is kept, because signed plans point at it. */
export const DELETE = withOssg(
  async (_req, { actor }, { params }) => {
    await retireSignature(actor, (await params).id);
    return ok(null);
  },
  { superAdmin: true }
);
