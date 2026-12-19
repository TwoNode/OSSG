/**
 * The link in the email that lets a surveyor open and save their Result sheet
 * without an OSSG account. The link names the Clearance and carries a keyed
 * hash of its id, so it cannot be guessed and nothing is stored: the same link
 * can be checked again later. Only an approved Clearance answers to it
 * (resultSheetService). See ossg/docs/clearance.md, "The Result sheet by email".
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSiteUrl } from "@/ossg/host/mail";

/** Keeps this hash apart from every other use of the same secret. */
const LABEL = "ossg-result-sheet:v1:";

/** The hash for one Clearance, or null while the server has no secret to key it with. */
export function resultToken(id: string): string | null {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`${LABEL}${id}`).digest("hex");
}

export function resultTokenOk(id: string, token: string): boolean {
  const expected = resultToken(id);
  if (!expected || token.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

/** The page that opens the sheet and asks the browser to save it, or null when no link can be made. */
export function resultSheetUrl(id: string): string | null {
  const token = resultToken(id);
  if (!token) return null;
  return `${getSiteUrl()}/result/${encodeURIComponent(id)}?t=${token}&print=1`;
}
