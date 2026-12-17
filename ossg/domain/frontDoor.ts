/**
 * The front door: which address does what. Pure; proxy.ts applies it.
 *
 *   surveyorgeneral.org, www.surveyorgeneral.org   the front door: only the landing
 *                                                  page. A visitor whose state was
 *                                                  stored goes on to that state's
 *                                                  own address; anything but the
 *                                                  landing page goes to a state too.
 *   lagos.surveyorgeneral.org                      a state's address: the platform
 *                                                  itself. Visiting it stores the state.
 *   anything else (staging., *.vercel.app,         left exactly as it is.
 *   localhost, previews)
 *
 * It does nothing at all unless a root domain is set, so staging and local runs never
 * feel it (ossg/docs/platform.md, "Addresses").
 */
import type { NigerianState } from "./states";

/** The cookie that holds a visitor's state, a slug from the list of states. */
export const STATE_COOKIE = "ossg_state";
/** A year, in seconds. */
export const STATE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export type FrontDoorConfig = {
  /** "surveyorgeneral.org", or null to switch the front door off. */
  rootDomain: string | null;
  /** The states taken on, each already checked against the states of Nigeria. */
  onboarded: readonly NigerianState[];
};

export type FrontDoorRequest = {
  host: string;
  pathname: string;
  search: string;
  method: string;
  /** What the visitor's cookie holds, if anything. Not trusted: checked here. */
  storedState: string | null;
};

export type FrontDoorDecision =
  | { action: "pass" }
  | { action: "redirect"; to: string }
  /** Let the request through and store this state in the visitor's cookie. */
  | { action: "remember"; slug: string };

const PASS: FrontDoorDecision = { action: "pass" };

/** Lower case, no port, no trailing dot. */
const plainHost = (host: string) =>
  host.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

/** The framework's own files and anything with a file ending: the landing page needs them. */
export function isAsset(pathname: string): boolean {
  if (pathname.startsWith("/_next/")) return true;
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  return /\.[A-Za-z0-9]{2,6}$/.test(last);
}

/** A page a person opened, not an asset or a call the page made. */
const isPage = (pathname: string, method: string) =>
  method === "GET" && !pathname.startsWith("/api/") && !isAsset(pathname);

export function routeHost(
  request: FrontDoorRequest,
  config: FrontDoorConfig
): FrontDoorDecision {
  const root = config.rootDomain?.trim().toLowerCase();
  if (!root || config.onboarded.length === 0) return PASS;
  const host = plainHost(request.host);
  const { pathname, search } = request;
  const at = (slug: string, path: string) => `https://${slug}.${root}${path}`;

  // A state's own address: the platform. Visiting a page there stores the state.
  const here = config.onboarded.find((s) => host === `${s.slug}.${root}`);
  if (here) {
    return isPage(pathname, request.method) && request.storedState !== here.slug
      ? { action: "remember", slug: here.slug }
      : PASS;
  }

  // Anything that is not the front door is left alone: staging, previews, local.
  if (host !== root && host !== `www.${root}`) return PASS;

  const stored =
    config.onboarded.find((s) => s.slug === request.storedState) ?? null;

  if (pathname === "/") {
    return stored
      ? { action: "redirect", to: at(stored.slug, `/${search}`) }
      : PASS;
  }
  if (isAsset(pathname)) return PASS;

  // Not the landing page: go to the visitor's state, the only state, or back to the landing page.
  const target =
    stored ?? (config.onboarded.length === 1 ? config.onboarded[0] : null);
  return {
    action: "redirect",
    to: target
      ? at(target.slug, `${pathname}${search}`)
      : `https://www.${root}/`,
  };
}
