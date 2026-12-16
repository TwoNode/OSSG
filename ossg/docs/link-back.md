# Linking a direct Clearance back to Surfboard (phase 6)

The Office clears a plan by the **direct route** (`clearance.md`) and prints a
result sheet. Later the surveyor adds the same plan in Surfboard; Surfboard's AI
autofill reads the official plan number from the drawing. This page is what
happens next.

A link exists **for display and to stop a second Clearance**. Nothing else
depends on it, so every doubt means "do not link".

## When Surfboard asks

Surfboard's server calls `POST {OSSG}/api/v1/partner/surfboard/clearance/link`
with `{ "planId": "<Surfboard plan id>" }` (signed for the surveyor, as the other
partner routes; `surfboard-link.md`):

- when the surveyor **adds** the plan, or **changes** its number or shape;
- when the surveyor **changes their SURCON number**: ask again for each of their
  plans that has no link yet.

OSSG never trusts the body. It reads the plan back from Surfboard (`POST
/plans/read`) and the surveyor's SURCON number (`GET /surveyors/{id}`).

## The rules

Link only when **all** hold, checked in this order:

| #   | Rule                                                                                                                   | Reason if not       |
| :-- | :--------------------------------------------------------------------------------------------------------------------- | :------------------ |
| 1   | The plan exists, is not deleted, and belongs to this surveyor                                                          | `PLAN_UNAVAILABLE`  |
| 2   | It is already linked to a directly cleared plan: **answer "linked" again, nothing else happens** (safe to repeat)      | (linked)            |
| 3   | It has a plan number                                                                                                   | `NO_PLAN_NUMBER`    |
| 4   | It does not already have a Clearance of its own (an application under way or approved through Surfboard)               | `ALREADY_CLEARED`   |
| 5   | The number is on a plan of an **approved direct** Clearance (same number as Surfboard compares: `domain/linkBack.ts`)  | `NOT_FOUND`         |
| 6   | That plan is not linked to any Surfboard plan yet                                                                      | `ALREADY_LINKED`    |
| 7   | The surveyor has a SURCON number (the made-up `SURCON_xxxxx` Surfboard gives when none was typed counts as none)       | `NO_SURCON`         |
| 8   | It is the SURCON number on the Clearance (case and spaces ignored)                                                     | `SURVEYOR_MISMATCH` |
| 9   | The shape matches: every corner of the cleared plan within 30 m of the Surfboard plan's shape, and the other way round | `SHAPE_MISMATCH`    |
| 10  | Surfboard accepts the plan as cleared (`POST /plans/{id}/link`)                                                        | `REFUSED`           |

A number cleared **through Surfboard** never links here: rule 5 looks at the
direct route only, so a number copied from such a plan finds nothing. A number
copied from someone else's direct Clearance fails rule 8 (the SURCON number) or 9.

**Nobody but the surveyor is told.** There is no notification, no officer sees an
attempt, and nothing is logged against an officer. The answer carries a message
that never says whose plan a number is (`LINK_MESSAGES` in `domain/linkBack.ts`).

## What a link does

In one OSSG transaction (the wait is the same as an approval's, `CALLS_SURFBOARD`):

1. Claim the OSSG plan: `surfboardPlanId`, `linkedAt` and `linkedByUserId` are set
   only if `surfboardPlanId` is still empty. The first request wins; the second,
   for the same plan, finds it linked and says so.
2. Call Surfboard `markLinked` **before the commit**. If Surfboard refuses (a
   conflict) nothing is saved here and the answer is `REFUSED` with Surfboard's
   words. If Surfboard does not answer, the error goes up (503) and nothing is saved:
   asking again is safe.

The Surfboard plan is then **CLEARED**: its number, pillar numbers and shape stay
fixed, its PDF and CAD files may change (the same lock as after an approval,
`surfboard-link.md`). OSSG's lock list counts a linked plan like an approved
application (`planLocks.ts`), so the surveyor cannot apply for a second Clearance.

Pillar numbers are written to the Surfboard plan **only** when its own pillars are
the cleared plan's corners, in the same order, to the centimetre. Otherwise only
the plan number and the CLEARED mark are written.

## Surfboard's side (TwoNode, not built)

`POST /api/v1/partner/ossg/plans/{planId}/link`
`{ surveyorUserId, clearanceNumber, planNumber, pillarLabels | null }`: in one
transaction lock the plan; answer 409 if it is not that surveyor's, deleted, held
by an application, already cleared, or another plan holds `planNumber`; otherwise
store the official number (replacing the typed form), the pillar numbers when
given, the Clearance Number and the CLEARED mark. Repeating it for the same plan
and numbers changes nothing.

Then show the surveyor the answer: "Linked to Clearance LS/CL/…" or the message.

## Where it shows in OSSG

- A linked plan reads "The surveyor has linked this plan in Surfboard." on the
  direct Clearance screen.
- The Super Admin report says "N of M plans linked in Surfboard" for each
  Clearance, so an Office can see which results never reached a surveyor's plan.

## Not done

- **No unlinking.** A wrong link would need Surfboard to lift CLEARED as well; the
  Office has not asked for it.
- **No retry job.** Surfboard asks again on the events above.
