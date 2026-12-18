/**
 * What is waiting for an officer, shown as counts on the sidebar and on the
 * Services cards. Pure.
 */

/** How many items are waiting for the signed-in officer, by service. */
export type WaitingCounts = {
  /** Plans at a stage the officer acts on (the "Waiting for me" list). */
  regularization: number;
  revocation: number;
  /** Surfboard applications where it is the officer's turn to approve. */
  clearanceApplications: number;
};

export const NO_WAITING: WaitingCounts = {
  regularization: 0,
  revocation: 0,
  clearanceApplications: 0,
};

/** The text on a count badge: nothing for none, "99+" above 99. */
export function badgeText(count: number | undefined): string | undefined {
  if (!count || count < 1) return undefined;
  return count > 99 ? "99+" : String(count);
}
