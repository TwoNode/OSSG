/**
 * Checks the signed link between OSSG and Surfboard from this machine, with no
 * sign-in and no data changed. Prints only statuses and OSSG's own readiness
 * list, never a secret.
 *
 *   node ossg/scripts/check-surfboard-link.mjs <env-file>
 *
 * The env file holds the same variables the deployment has: OSSG_PARTNER_SECRET
 * and BASE_URL (OSSG's address) for Surfboard -> OSSG; SURFBOARD_LINK_SECRET,
 * SURFBOARD_API_URL and, for a staging Surfboard behind Vercel's sign-in,
 * SURFBOARD_PROTECTION_BYPASS for OSSG -> Surfboard. A direction whose
 * variables are missing is skipped. See ossg/docs/surfboard-clearance.md,
 * "Testing on staging".
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node ossg/scripts/check-surfboard-link.mjs <env-file>");
  process.exit(2);
}
const text = readFileSync(file, "utf8");
const get = (key) => {
  const line = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  return line ? line[1].trim().replace(/^["']|["']$/g, "") : "";
};

const sign = (secret, timestamp, method, path, body) =>
  createHmac("sha256", secret)
    .update(`${timestamp}.${method}.${path}.${body}`)
    .digest("hex");

async function ask(label, url, headers) {
  try {
    const res = await fetch(url, { headers });
    const body = await res.json().catch(() => null);
    console.log(`${label}: ${res.status}`);
    return { status: res.status, body };
  } catch (error) {
    console.log(`${label}: no answer (${error.cause?.code ?? error.message})`);
    return { status: 0, body: null };
  }
}

// Surfboard -> OSSG: what Surfboard's server sends for a surveyor.
const ossgBase = get("BASE_URL").replace(/\/+$/, "");
const partner = get("OSSG_PARTNER_SECRET");
if (ossgBase && partner) {
  const path = "/api/v1/partner/surfboard/clearance/options";
  const call = (secret) => {
    const timestamp = String(Date.now());
    const surveyor = "link-check";
    return ask(
      secret === partner
        ? "Surfboard -> OSSG, right secret"
        : "Surfboard -> OSSG, wrong secret (must be 401)",
      `${ossgBase}${path}?search=`,
      {
        "X-OSSG-Timestamp": timestamp,
        "X-Surveyor-Id": surveyor,
        "X-OSSG-Signature": sign(
          secret,
          timestamp,
          "GET",
          `${path}|${surveyor}`,
          ""
        ),
      }
    );
  };
  const right = await call(partner);
  await call(`${partner}x`);
  const blockers = right.body?.data?.blockers;
  if (Array.isArray(blockers)) {
    console.log(
      blockers.length
        ? `Applications are switched off. Set these first:\n - ${blockers.join("\n - ")}`
        : "Applications are switched on: nothing is keeping a surveyor from applying."
    );
  }
} else {
  console.log(
    "Surfboard -> OSSG: skipped (BASE_URL or OSSG_PARTNER_SECRET missing)"
  );
}

// OSSG -> Surfboard: what OSSG's server sends.
const surfboardBase = get("SURFBOARD_API_URL").replace(/\/+$/, "");
const link = get("SURFBOARD_LINK_SECRET");
if (surfboardBase && link) {
  const path = "/api/v1/partner/ossg/holds";
  const bypass = get("SURFBOARD_PROTECTION_BYPASS");
  const call = (secret, label) => {
    const timestamp = String(Date.now());
    return ask(label, `${surfboardBase}${path}`, {
      "X-OSSG-Timestamp": timestamp,
      "X-OSSG-Signature": sign(secret, timestamp, "GET", path, ""),
      ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
    });
  };
  await call(link, "OSSG -> Surfboard, right secret");
  await call(`${link}x`, "OSSG -> Surfboard, wrong secret (must be 401)");
} else {
  console.log(
    "OSSG -> Surfboard: skipped (SURFBOARD_API_URL or SURFBOARD_LINK_SECRET missing)"
  );
}
