/**
 * The first-run setup page's endpoints. No sign-in (there is no account yet):
 * a setup token (SETUP_TOKEN) stands in, and both calls stop working once a
 * Super Admin exists.
 */
import { NextRequest, NextResponse } from "next/server";
import { setupSchema } from "@/ossg/domain/setup";
import {
  consumeRateLimit,
  ForbiddenError,
  getClientIp,
  handleApiError,
  RateLimitError,
  validateBody,
  validateCSRF,
} from "@/ossg/host/http";
import {
  createFirstSuperAdmin,
  setupIsOpen,
} from "@/ossg/server/services/setupService";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

async function limit(req: NextRequest, name: string, max: number) {
  const allowed = await consumeRateLimit(
    `${name}:${getClientIp(req)}`,
    undefined,
    { max, windowMs: FIFTEEN_MINUTES }
  );
  if (!allowed) throw new RateLimitError();
}

/** Whether the form should be shown. */
export async function GET(req: NextRequest) {
  try {
    await limit(req, "ossg-setup-status", 60);
    return NextResponse.json({
      success: true as const,
      data: { open: await setupIsOpen() },
    });
  } catch (error) {
    return handleApiError(error, { route: "ossg/setup" });
  }
}

/** Creates the first Super Admin. Every try, right or wrong, counts toward the limit. */
export async function POST(req: NextRequest) {
  try {
    if (!validateCSRF(req)) throw new ForbiddenError();
    await limit(req, "ossg-setup", 8);
    const input = await validateBody(req, setupSchema);
    const { email } = await createFirstSuperAdmin(input, getClientIp(req));
    return NextResponse.json(
      { success: true as const, data: { email } },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, { route: "ossg/setup" });
  }
}
