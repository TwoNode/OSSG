/**
 * Linking a plan a surveyor adds in Surfboard to a plan that the Office already
 * cleared by the direct route (ossg/docs/link-back.md). Pure.
 *
 * A link is for display and to stop a second Clearance; nothing else depends on
 * it. So every doubt means "do not link": nobody is told but the surveyor, who
 * is shown why and may try again after changing the plan or their SURCON number.
 */

/**
 * "The same plan number", as Surfboard compares them (a copy of
 * `surfboard/utils/planNumber.ts` in TwoNode): trimmed, upper case, spaces
 * collapsed, trailing `_` and `.` dropped. `/` and `-` stay.
 */
export function normalizePlanNumber(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/[_.\s]+$/, "");
}

/** A SURCON number as it is compared: case and spaces do not matter. */
export const surconKey = (value: string | null | undefined): string =>
  (value ?? "").replace(/\s+/g, "").toUpperCase();

export const LINK_REASONS = [
  "PLAN_UNAVAILABLE",
  "NO_PLAN_NUMBER",
  "ALREADY_CLEARED",
  "NOT_FOUND",
  "ALREADY_LINKED",
  "NO_SURCON",
  "SURVEYOR_MISMATCH",
  "SHAPE_MISMATCH",
  "REFUSED",
] as const;
export type LinkReason = (typeof LINK_REASONS)[number];

/**
 * What the surveyor is told. It must not reveal whose plan a number is: a
 * number found but not theirs reads the same as one not found would, except
 * for the SURCON hint, which only names their own account.
 */
export const LINK_MESSAGES: Record<LinkReason, string> = {
  PLAN_UNAVAILABLE: "This plan can no longer be linked.",
  NO_PLAN_NUMBER: "Add the plan number from the cleared plan, then try again.",
  ALREADY_CLEARED: "This plan already has a Clearance.",
  NOT_FOUND:
    "No plan cleared directly by the Office has this number. Check the plan number.",
  ALREADY_LINKED:
    "The plan with this number is already linked to another Surfboard plan.",
  NO_SURCON:
    "Add your SURCON number to your account, then try again. It must match the one on the Clearance.",
  SURVEYOR_MISMATCH:
    "The SURCON number on your account is not the one on this Clearance. Check your SURCON number.",
  SHAPE_MISMATCH:
    "The shape of this plan is not the shape that was cleared. Check its coordinates.",
  REFUSED: "Surfboard could not mark this plan as cleared. Try again later.",
};

export type LinkResult =
  | { linked: true; clearanceNumber: string; planNumber: string }
  | { linked: false; reason: LinkReason; message: string };

export const notLinked = (
  reason: LinkReason,
  message?: string
): LinkResult => ({
  linked: false,
  reason,
  message: message ?? LINK_MESSAGES[reason],
});
