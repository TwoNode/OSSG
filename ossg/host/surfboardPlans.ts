/**
 * HOST ADAPTER: the surveyor's Surfboard plans, read for a Clearance
 * application, the hold that keeps them still while it is with the officers,
 * and the official numbers written back when it is approved. Everything goes to
 * Surfboard over its API; see ossg/docs/surfboard-link.md for the contract and
 * the order of the calls. See ossg/README.md.
 */
import { callSurfboard } from "@/ossg/host/surfboardClient";

export type SurfboardPlanRow = {
  id: string;
  planNumber: string;
  surveyTitle: string;
  planType: string;
  deededArea: string;
  ownerId: string | null;
  deleted: boolean;
  status: string;
  redCopyStatus: string;
  sharedWith: string[];
  geometry: unknown;
  /** As Surfboard keeps them: easting, northing and the pillar number the surveyor typed. */
  pillars: unknown;
  pdfFiles: string[];
  cadFiles: string[];
  ward: string | null;
  lcda: string | null;
  lga: string | null;
  inOpenTransfer: boolean;
  updatedAt: Date;
};

type Wire = Omit<SurfboardPlanRow, "updatedAt"> & { updatedAt: string };
const fromWire = (row: Wire): SurfboardPlanRow => ({
  ...row,
  updatedAt: new Date(row.updatedAt),
});

export async function readPlans(ids: string[]): Promise<SurfboardPlanRow[]> {
  if (ids.length === 0) return [];
  const rows = await callSurfboard<Wire[]>("POST", "/plans/read", { ids });
  return rows.map(fromWire);
}

/** The surveyor's own plans, newest first, and layouts shared with them. */
export async function plansForApplication(
  userId: string,
  search: string
): Promise<SurfboardPlanRow[]> {
  const rows = await callSurfboard<Wire[]>("POST", "/plans/for-application", {
    userId,
    search,
  });
  return rows.map(fromWire);
}

/** A short-lived link to a plan's stored file, for an officer. */
export async function planFileLink(
  stored: string,
  fileName: string
): Promise<string> {
  const { url } = await callSurfboard<{ url: string }>(
    "POST",
    "/plans/file-link",
    { stored, fileName }
  );
  return url;
}

/**
 * A plan's stored PDF, to read the name off it. Null when it cannot be fetched
 * (a missing file, a slow answer, too large): the officer then types the name.
 */
export async function planPdfBytes(
  stored: string,
  fileName: string
): Promise<Buffer | null> {
  try {
    const url = await planFileLink(stored, fileName);
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length > 0 && bytes.length <= 25 * 1024 * 1024 ? bytes : null;
  } catch {
    return null;
  }
}

/** Who the surveyor is, for the application and for telling them. */
export async function surveyorContact(userId: string): Promise<{
  name: string;
  email: string;
  surconNumber: string | null;
} | null> {
  return callSurfboard("GET", `/surveyors/${encodeURIComponent(userId)}`);
}

export type HoldInput = {
  applicationId: string;
  surveyorUserId: string;
  /** The Layout Plan the plans sit in: locked as LAYOUT, and shared by many applications. */
  layout: { id: string; updatedAt: Date };
  /** Each plan with the `updatedAt` it had when it was checked. */
  plans: { id: string; updatedAt: Date }[];
  /** The payment reference this application used. */
  rrr: string;
};

/**
 * Step 1 of submitting: asks Surfboard to hold the plans still (they become
 * SUBMITTED and the Layout Plan LAYOUT) and to take the payment reference as
 * spent. Surfboard refuses (409) if any plan changed since it was checked, is
 * locked, is in a transfer or is already in an application, or if the reference
 * was used. If saving the application then fails, the caller calls
 * `releaseHold`; a lock that could not be released is found by
 * ossg/scripts/reconcile-holds.ts. Surfboard errs towards keeping a plan locked.
 */
export async function holdPlans(input: HoldInput): Promise<void> {
  const wire = (p: { id: string; updatedAt: Date }) => ({
    id: p.id,
    updatedAt: p.updatedAt.toISOString(),
  });
  await callSurfboard("POST", "/holds", {
    ...input,
    layout: wire(input.layout),
    plans: input.plans.map(wire),
  });
}

/**
 * A top-up paid on a query: tells Surfboard this reference is spent, so it
 * refuses it for a Certificate of Deposit batch. Surfboard answers 409 if it
 * already used it.
 */
export const claimPayment = (applicationId: string, rrr: string) =>
  callSurfboard("POST", `/holds/${applicationId}/payments`, { rrr });

/**
 * Frees the plans: the application was closed, or saving it failed. The
 * payment reference stays spent (the Office keeps the money) unless `unspent`
 * is set, which says the application was never saved, so the surveyor may use
 * the same receipts again.
 */
export const releaseHold = (
  applicationId: string,
  options: { unspent?: boolean } = {}
) =>
  callSurfboard(
    "DELETE",
    `/holds/${applicationId}${options.unspent ? "?unspent=1" : ""}`
  );

/** A query is open (QUERIED, plans stay locked) or answered (SUBMITTED). */
export const setHoldState = (
  applicationId: string,
  state: "SUBMITTED" | "QUERIED"
) => callSurfboard("PATCH", `/holds/${applicationId}`, { state });

export type OfficialNumbers = {
  planId: string;
  planNumber: string | null;
  /** Set only when the corners are the plan's own pillars in order. */
  pillarLabels: string[] | null;
};

/**
 * Approval: writes the official numbers onto the plans and marks them cleared
 * (CLEARED: numbers and shape stay fixed). Safe to repeat for the same
 * application. Returns the number each plan had before, by plan id. Surfboard
 * answers 409 if another plan already holds a number.
 */
export async function completeHold(
  applicationId: string,
  numbers: OfficialNumbers[]
): Promise<Record<string, string>> {
  const { previous } = await callSurfboard<{
    previous: Record<string, string>;
  }>("POST", `/holds/${applicationId}/complete`, { plans: numbers });
  return previous;
}

/** Surfboard's own count of this surveyor's applications that still hold plans. */
export const surveyorHasOpenHolds = async (userId: string) =>
  (
    await callSurfboard<{ open: number }>(
      "GET",
      `/surveyors/${encodeURIComponent(userId)}/holds`
    )
  ).open > 0;

/** Every application id Surfboard holds plans for (for ossg/scripts/reconcile-holds.ts). */
export const listHolds = () =>
  callSurfboard<{ applicationId: string }[]>("GET", "/holds");

/**
 * Link-back (ossg/docs/link-back.md): a plan the surveyor added in Surfboard is
 * the one the Office cleared directly. Asks Surfboard to mark it CLEARED with
 * the official numbers, as `completeHold` does for an application, but with no
 * hold. Surfboard answers 409 if the plan is gone, not the surveyor's, held, or
 * already cleared, or if another plan holds the number. Safe to repeat.
 */
export const markLinked = (input: {
  planId: string;
  surveyorUserId: string;
  clearanceNumber: string;
  planNumber: string;
  /** Set only when the corners are the plan's own pillars in order. */
  pillarLabels: string[] | null;
}) =>
  callSurfboard("POST", `/plans/${encodeURIComponent(input.planId)}/link`, {
    surveyorUserId: input.surveyorUserId,
    clearanceNumber: input.clearanceNumber,
    planNumber: input.planNumber,
    pillarLabels: input.pillarLabels,
  });
