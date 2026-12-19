/** The second OSSG endpoint with no sign-in: what the Result sheet link in the surveyor's email opens. */
import { NextRequest, NextResponse } from "next/server";
import {
  consumeRateLimit,
  getClientIp,
  handleApiError,
  RateLimitError,
} from "@/ossg/host/http";
import { publicResultSheet } from "@/ossg/server/services/resultSheetService";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ clearanceId: string }> }
) {
  try {
    const allowed = await consumeRateLimit(
      `ossg-result:${getClientIp(req)}`,
      undefined,
      { max: 30 }
    );
    if (!allowed) throw new RateLimitError();
    const data = await publicResultSheet(
      (await params).clearanceId,
      req.nextUrl.searchParams.get("t") ?? ""
    );
    return NextResponse.json(
      { success: true as const, data },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return handleApiError(error, { route: "ossg/result" });
  }
}
