/**
 * HOST ADAPTER: the one way OSSG calls Surfboard. Surfboard is a separate
 * product with its own database, so everything OSSG needs from it (plan
 * numbers, surveyors, receipts, a surveyor's plans and the holds on them)
 * crosses this client. The contract is in ossg/docs/surfboard-link.md.
 *
 * Each request is signed: `X-OSSG-Timestamp` (milliseconds) and
 * `X-OSSG-Signature`, the hex HMAC-SHA256 of `timestamp.METHOD.path.body`
 * under SURFBOARD_LINK_SECRET. Surfboard refuses a request older than five
 * minutes or with a wrong signature.
 */
import crypto from "node:crypto";
import {
  ApiError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/ossg/host/http";

const PREFIX = "/api/v1/partner/ossg";
const TIMEOUT_MS = 20_000;

/**
 * A page of Surfboard's website, for links in OSSG's emails to surveyors. One app serves Surfboard's pages
 * and its API, so this is the same address as the API. Null while Surfboard is not set up.
 */
export function surfboardPageUrl(path: string): string | null {
  const base = process.env.SURFBOARD_API_URL?.trim().replace(/\/+$/, "");
  return base ? `${base}${path}` : null;
}

/** Raised when Surfboard cannot be reached or answers with something unexpected. */
export class SurfboardUnavailableError extends ApiError {
  constructor(
    message = "The surveyors' portal is not answering. Try again in a moment."
  ) {
    super(503, "SURFBOARD_UNAVAILABLE", message);
  }
}

const settings = () => {
  const base = process.env.SURFBOARD_API_URL?.trim().replace(/\/+$/, "");
  const secret = process.env.SURFBOARD_LINK_SECRET;
  if (!base || !secret) throw new SurfboardUnavailableError();
  return { base, secret };
};

/**
 * Only for a staging Surfboard that sits behind Vercel's sign-in wall: Vercel lets a
 * request through when it carries the project's bypass secret in this header. Without
 * the variable nothing is added, so a live Surfboard is called exactly as before.
 */
export const bypassHeaders = (): Record<string, string> => {
  const bypass = process.env.SURFBOARD_PROTECTION_BYPASS?.trim();
  return bypass ? { "x-vercel-protection-bypass": bypass } : {};
};

export const surfboardConfigured = () =>
  Boolean(process.env.SURFBOARD_API_URL && process.env.SURFBOARD_LINK_SECRET);

export const sign = (
  secret: string,
  timestamp: string,
  method: string,
  path: string,
  body: string
) =>
  crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${method}.${path}.${body}`)
    .digest("hex");

type Envelope<T> =
  | { success: true; data: T }
  | { success: false; error?: string; code?: string; details?: unknown };

/** Sends one signed request and returns `data`, or throws the error Surfboard named. */
export async function callSurfboard<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown
): Promise<T> {
  const { base, secret } = settings();
  const fullPath = `${PREFIX}${path}`;
  const text = body === undefined ? "" : JSON.stringify(body);
  const timestamp = String(Date.now());
  let response: Response;
  try {
    response = await fetch(`${base}${fullPath}`, {
      method,
      headers: {
        ...bypassHeaders(),
        "Content-Type": "application/json",
        "X-OSSG-Timestamp": timestamp,
        "X-OSSG-Signature": sign(
          secret,
          timestamp,
          method,
          fullPath.split("?")[0],
          text
        ),
      },
      body: text || undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SurfboardUnavailableError();
  }
  const payload = (await response
    .json()
    .catch(() => null)) as Envelope<T> | null;
  if (response.ok && payload?.success) return payload.data;
  if (!payload) throw new SurfboardUnavailableError();
  if (payload.success) throw new SurfboardUnavailableError();
  const message = payload.error ?? "The surveyors' portal refused the request.";
  if (response.status === 404) throw new NotFoundError("Record");
  if (response.status === 409) throw new ConflictError(message);
  if (response.status === 400 && payload.code === "VALIDATION_ERROR") {
    throw new ValidationError(payload.details ?? { _: message }, message);
  }
  throw new SurfboardUnavailableError();
}
