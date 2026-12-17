/**
 * Which address does what (ossg/docs/platform.md, "Addresses"; the rules are in
 * ossg/domain/frontDoor.ts). Off unless OSSG_ROOT_DOMAIN is set, so it is never felt on
 * staging, on a preview or on a developer's machine.
 *
 *   OSSG_ROOT_DOMAIN        the bare domain, e.g. surveyorgeneral.org
 *   OSSG_ONBOARDED_STATES   the states taken on, e.g. lagos (comma separated, each
 *                           checked against the states of Nigeria). Lagos if unset.
 */
import { NextResponse, type NextRequest } from "next/server";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import {
  routeHost,
  STATE_COOKIE,
  STATE_COOKIE_MAX_AGE,
  type FrontDoorConfig,
} from "@/ossg/domain/frontDoor";
import { parseOnboarded } from "@/ossg/domain/states";

let warned = false;

function frontDoorConfig(): FrontDoorConfig {
  const raw = process.env.OSSG_ONBOARDED_STATES?.trim();
  const { states, invalid } = parseOnboarded(raw || OSSG_CONFIG.homeState);
  if (invalid.length > 0 && !warned) {
    warned = true;
    console.warn(
      `OSSG_ONBOARDED_STATES has entries that are not states of Nigeria and are ignored: ${invalid.join(", ")}`
    );
  }
  return {
    rootDomain: process.env.OSSG_ROOT_DOMAIN?.trim() || null,
    onboarded: states,
  };
}

export function proxy(request: NextRequest) {
  const door = frontDoorConfig();
  const decision = routeHost(
    {
      host: request.headers.get("host") ?? request.nextUrl.host,
      pathname: request.nextUrl.pathname,
      search: request.nextUrl.search,
      method: request.method,
      storedState: request.cookies.get(STATE_COOKIE)?.value ?? null,
    },
    door
  );

  if (decision.action === "redirect") {
    // Temporary, and the method is kept: a state may be added later.
    return NextResponse.redirect(decision.to, 307);
  }
  const response = NextResponse.next();
  if (decision.action === "remember") {
    response.cookies.set({
      name: STATE_COOKIE,
      value: decision.slug,
      // Shared by every address under the root domain, so the front door can read it.
      domain: `.${door.rootDomain}`,
      path: "/",
      maxAge: STATE_COOKIE_MAX_AGE,
      secure: true,
      sameSite: "lax",
      httpOnly: true,
    });
  }
  return response;
}

export const config = {
  // Not the framework's static files; the rules also let such files through.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
