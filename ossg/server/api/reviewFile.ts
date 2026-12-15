import { NotFoundError } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { fileLink } from "@/ossg/server/services/applicationReview";

/** `?plan=<application plan id>&kind=PDF|CAD&index=0`: a short link to one kept file. */
export const GET = withOssg(async (req, { actor }, { params }) => {
  const { applicationId } = await params;
  const q = req.nextUrl.searchParams;
  const kind = q.get("kind");
  const index = Number(q.get("index"));
  if (
    (kind !== "PDF" && kind !== "CAD") ||
    !Number.isInteger(index) ||
    index < 0 ||
    !q.get("plan")
  ) {
    throw new NotFoundError("File");
  }
  return ok(await fileLink(actor, applicationId, q.get("plan")!, kind, index));
});
