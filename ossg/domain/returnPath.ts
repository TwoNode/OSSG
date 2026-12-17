import { OSSG_CONFIG } from "./config";

/** The sign-in page reads this query value and, after signing in, goes there. */
export const RETURN_PARAM = "post_login_redirect_url";

/** Pages that must not be a place to come back to (signing in from them makes no sense). */
const NOT_A_PLACE = new Set<string>([
  OSSG_CONFIG.homePath,
  OSSG_CONFIG.loginPath,
  OSSG_CONFIG.resetPasswordPath,
  `${OSSG_CONFIG.homePath}/setup`,
]);

const LONGEST = 2000;

/**
 * Where to send someone who has to sign in first, so that signing in brings them
 * back to the page they were opening, with the same query. Only a page inside the
 * platform counts, and the start page does not: after signing in that one is chosen
 * from the officer's role. Anything else gives the plain sign-in address.
 */
export function loginUrlFor(here: { pathname: string; search?: string }) {
  const path = here.pathname.replace(/\/+$/, "") || "/";
  const target = path + (here.search ?? "");
  const inside = path.startsWith(`${OSSG_CONFIG.homePath}/`);
  if (!inside || NOT_A_PLACE.has(path) || target.length > LONGEST) {
    return OSSG_CONFIG.loginPath;
  }
  return `${OSSG_CONFIG.loginPath}?${RETURN_PARAM}=${encodeURIComponent(target)}`;
}
