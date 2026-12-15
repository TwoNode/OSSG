import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { handleApiError, UnauthenticatedError } from "@/ossg/host/http";
import { sign } from "@/ossg/host/surfboardClient";

const MAX_AGE_MS = 5 * 60 * 1000;

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/**
 * A route for a signed-in Surfboard surveyor, called by Surfboard's server on
 * their behalf: the surveyor never talks to OSSG directly, so there is no
 * surveyor session or cookie here. Surfboard signs each request with
 * OSSG_PARTNER_SECRET and names the surveyor in `X-Surveyor-Id`; the signature
 * covers that id, the method, the path and the body, and expires after five
 * minutes. See ossg/docs/surfboard-link.md.
 */
export function withSurveyor(
  handler: (
    req: NextRequest,
    ctx: { userId: string },
    routeCtx?: any
  ) => Promise<NextResponse>,
  // Kept for the handlers' call sites: a service call carries no cookies, so
  // there is no cross-site forgery to check for either way.
  _opts: { mutates?: boolean } = {}
) {
  return async (req: NextRequest, routeCtx?: any) => {
    try {
      const secret = process.env.OSSG_PARTNER_SECRET;
      const timestamp = req.headers.get("x-ossg-timestamp") ?? "";
      const signature = req.headers.get("x-ossg-signature") ?? "";
      const userId = req.headers.get("x-surveyor-id") ?? "";
      const age = Math.abs(Date.now() - Number(timestamp));
      if (!secret || !userId || !signature || !(age <= MAX_AGE_MS)) {
        throw new UnauthenticatedError();
      }
      const body = await req.clone().text();
      const expected = sign(
        secret,
        timestamp,
        req.method,
        `${req.nextUrl.pathname}|${userId}`,
        body
      );
      if (!safeEqual(expected, signature)) throw new UnauthenticatedError();
      return await handler(req, { userId }, routeCtx);
    } catch (err) {
      return handleApiError(err, {
        route: req.nextUrl.pathname,
        method: req.method,
      });
    }
  };
}
