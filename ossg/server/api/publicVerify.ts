/** The one OSSG endpoint with no sign-in: what a QR code on a plan opens. */
import { NextRequest, NextResponse } from "next/server";
import {
  consumeRateLimit,
  getClientIp,
  handleApiError,
  RateLimitError,
} from "@/ossg/host/http";
import { publicPlan } from "@/ossg/server/services/signingService";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ publicId: string }> }
) {
  try {
    const allowed = await consumeRateLimit(
      `ossg-verify:${getClientIp(req)}`,
      undefined,
      { max: 60 }
    );
    if (!allowed) throw new RateLimitError();
    const data = await publicPlan((await params).publicId);
    return NextResponse.json({ success: true as const, data });
  } catch (error) {
    return handleApiError(error, { route: "ossg/verify" });
  }
}
