# Clearance through Surfboard

A surveyor applies for Clearance of the plans saved in Surfboard. Two officers
approve it, and the official pillar and plan numbers are written back onto the
plans. Built as phase 5. **Surfboard is a separate product with its own database**
(the move out of TwoNode, 2026-12-15): OSSG holds the applications, Surfboard holds
the plans, and the two talk over a signed API
([`surfboard-link.md`](surfboard-link.md)). The surveyor's pages are Surfboard's;
they call Surfboard, which calls OSSG on the surveyor's behalf. The direct route (an officer enters everything) is
[`clearance.md`](clearance.md); both share one table, `OssgClearance`, told apart
by `source` (`DIRECT` or `SURFBOARD`). Every read of the direct route filters on
`source = DIRECT`, so neither route sees the other's rows.

## Steps

1. **Choose.** The surveyor opens **Clearance** in Surfboard
   (`/surfboard/dashboard/clearance`, a subscription is needed), then **Apply**. They pick the
   Layout Plan, the property type and up to 20 of their own plans. Each plan can
   use its saved pillar coordinates, or coordinates pasted for it.
2. **Check.** Nothing is saved. The server checks each plan and the Layout Plan
   (`domain/surfboardClearance.ts`), reads the corners, finds the area, compares
   the corners with the plan's saved shape, and shows the fee. A pillar
   table that does not match the shape (further than 30 m, `domain/shapeCheck.ts`)
   is refused.
3. **Pay and submit.** The surveyor pays once for the whole application (the sum
   of each plan's Clearance and Charting fee, from the `clearance.fees` setting)
   with the `clearance.revenueCode`, and pastes the LASG and Remita receipt links.
   They go through Surfboard's own check (OSSG asks Surfboard to run
   `checkReceiptPair`: links, payer, amount, status, and that the LASG receipt shows
   the revenue code), and the amount must match to the naira. One payment, one use:
   the RRR is refused if a batch, a query fee or another Clearance used it.
   Two databases cannot share a transaction, so submitting is a short sequence
   (`submitApplication`): OSSG asks Surfboard to **hold** the plans (Surfboard
   compares each plan's `updatedAt` with what was checked, locks them and takes the
   RRR as spent); OSSG then saves the application as `SUBMITTED`; if saving fails
   OSSG **releases** the hold. A lock that could not be released is found by
   `scripts/reconcile-holds.ts`. Surfboard errs towards keeping a plan locked. The
   application keeps a snapshot of each plan, its fee and its files, so the
   officers decide on what was sent, not on what the plan says later.
4. **Charting Officer approves**, then **Clearance Officer approves** and
   completes it. A Clearance Officer with "direct route" may approve without the
   Charting Officer (the application then says "Clearance approved, charting
   pending"). Completing gives every pillar number and plan number and the
   Clearance Number in one `numberingTransaction`, or none. Where a corner
   matches several pillars the officer is shown the choices (`picks`).
   **The name on each plan** is read from the first PDF of the plan the surveyor
   submitted (fetched from Surfboard) just before the Clearance Officer's
   approval; one that cannot be read leaves the approval refused until the officer
   types it in the plan's **Name on plan N** box. It is shown with the plan and
   printed on the Result sheet.
5. **Written back.** Inside the approval transaction OSSG calls Surfboard's
   `complete` once for all the plans; if Surfboard refuses (a number is already
   taken) nothing is saved here and the officer can try again. The plan's number
   becomes the official one (the surveyor's own is kept in `previousPlanNumber`). When the corners were the plan's own
   pillars in order (the coordinates box was left empty), each pillar's
   `pillarNumber` is replaced too; pasted coordinates never change them. The
   surveyor is emailed each plan's official number and pillar numbers, a
   **Download the Result sheet** button (the same sheet as the direct route; see
   [`clearance.md`](clearance.md), "By email"), and the
   application's page in Surfboard shows both.

## After approval

The Clearance Officer's page for an approved application has a **Result sheet**
button (the sheet opens ready to print) and **Change this plan** on each plan:
name, property type and values, coordinates, with the plan number kept as a
counter and pillar numbers kept by position ([`clearance.md`](clearance.md),
"Changing an approved plan"). Saving writes every plan's current official number
to Surfboard through the same `complete` call as approval, inside the
transaction, so a refusal saves nothing. This relies on Surfboard accepting a
second `complete` for an application that is already complete, with new numbers;
that has been tested here against a stand-in only, so confirm it on Surfboard's
side before using the change on a live application.

## Queries

Either officer can query a submitted application. It becomes `QUERIED` and stops
for both officers. The surveyor may edit the plan in Surfboard (the plan stays
locked against deletion, sharing and transfer), then answers. The answer reads
the plans again (or takes pasted replacement coordinates), works the fee out again,
and asks for the **difference** if it went up (a top-up payment, a lower fee is
not refunded). Every approval is voided, so both approve again.

## Closing

The Super Admin can close a submitted or queried application with a reason. The
plans are freed. The fee is **not** refunded.

## Locks on Surfboard plans

Surfboard enforces the locks on its own write paths, from the hold it keeps (its
side of [`surfboard-link.md`](surfboard-link.md)); OSSG decides which lock a plan has
(`server/services/planLocks.ts`, `lockKinds`) and shows it on the apply screen. The
table is the contract:

| Lock        | When                                   | Refused                                                               |
| :---------- | :------------------------------------- | :-------------------------------------------------------------------- |
| `SUBMITTED` | a plan in a submitted application      | edit, delete, share, unshare, transfer, Certificate of Deposit submit |
| `QUERIED`   | its application is queried             | everything except editing                                             |
| `LAYOUT`    | the Layout Plan of an open application | edit and delete (sharing and viewing stay open)                       |
| `CLEARED`   | its application was approved           | everything except changing its PDF and CAD files, and viewing         |

A cleared plan keeps its numbers and shape (`planService.updateSurfPlan` ignores
every other field). A plan with an open application, or already cleared, cannot
be put in another. A surveyor cannot close their Surfboard account while an
application is with the officers (`OPEN_CLEARANCE`; Surfboard checks its own holds).

## Where things are

| What              | Where                                                                                                                                                        |
| :---------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules (pure)      | `domain/surfboardClearance.ts`, `domain/shapeCheck.ts`, `domain/applicationViews.ts`                                                                         |
| Checking and fees | `server/services/applicationEvaluate.ts`                                                                                                                     |
| Surveyor side     | `server/services/applicationService.ts` (`applyOptions`, `previewApplication`, `submitApplication`, `listMine`, `getMine`, `answerQuery`)                    |
| Officers' side    | `server/services/applicationReview.ts` (`reviewQueue`, `reviewDetail`, `fileLink`, `approveApplication`, `raiseQuery`, `closeApplication`, `applicationMap`) |
| Views             | `server/services/applicationView.ts`                                                                                                                         |
| Locks, payments   | `server/services/planLocks.ts`, `server/services/payments.ts`                                                                                                |
| Host adapters     | `host/receipts.ts`, `host/surfboardPlans.ts`, `host/surfboardClient.ts`                                                                                      |
| Routes            | surveyor (called by Surfboard's server, signed) `/api/v1/partner/surfboard/clearance/*`; officers `/api/v1/ossg/surfboard-clearance/*`                       |
| Pages             | surveyor `/surfboard/dashboard/clearance/*` (built in Surfboard's repository); officers `/ossg/clearance-applications/*` ([`access.md`](access.md))          |

## Testing on staging

A surveyor can apply only when **all** of these are true. The first two are on this
side, the rest on Surfboard's.

1. **OSSG allows applications.** The apply screen shows a list of blockers while
   they are not: the Clearance revenue code is still the placeholder, or a state or
   LGA has no abbreviation (the plan number cannot be written). The Super Admin sets
   the revenue code in **Settings** and the abbreviations in **Areas**; the surveyor's
   page then opens up. `ossg/scripts/check-surfboard-link.mjs` prints the same list.
2. **The two sides agree on the secrets.** Surfboard's `OSSG_API_URL` is OSSG's
   address, its `OSSG_PARTNER_SECRET` is OSSG's value of the same name, and OSSG's
   `SURFBOARD_LINK_SECRET` is Surfboard's (a staging Surfboard behind Vercel's
   sign-in also needs `SURFBOARD_PROTECTION_BYPASS` here). Surfboard shows the
   Clearance menu only when both its variables are set. Run the script to check each
   direction without signing in:

   ```text
   node ossg/scripts/check-surfboard-link.mjs <env-file>
   ```

   A right secret answers 200 and a wrong one 401. It changes nothing and prints no
   secret.

3. **The surveyor has an active Surfboard subscription.** The Clearance menu and every
   change (apply, answer a query) need one; reading one's applications does not.
4. **The surveyor's profile has a SURCON number** (the placeholder `SURCON_xxxxx`
   counts as none) and at least one saved plan with a pillar table, plus a plan to
   use as the Layout Plan.
5. **Two real payment receipts.** The last step pastes a LASG and a Remita receipt
   link, and Surfboard reads them (`checkReceiptPair`: payer, amount to the naira,
   revenue code, status). Nothing on staging makes a receipt that passes, so the
   **Submit** step can only be tried with a real, small payment (set a small
   fee in Settings first) or against `fakeSurfboard.ts` in the tests. Everything
   before it (choose, check, fee) works without one.

## Choices that are mine, to confirm

- The 30 m shape tolerance, 20 plans per application, 10 payment attempts per 10
  minutes, and refusing a multi-parcel Surfboard plan.
- Fees: one payment for all plans, no refund on closing, top-up only for a rise.
- The revenue code is read from the LASG receipt by a case-insensitive text match
  and has **not** been tried on a real receipt.
- Account closure is refused while an application is open (mobile apps must
  handle the reason `OPEN_CLEARANCE`).
- Surfboard lock indicators on the plan screens are not built: a refused action
  says why. The Clearance page shows each plan's lock.
- Applications are made only when the revenue code, the state and LGA
  abbreviations and the areas are set (`getReadiness`; an LCDA's abbreviation is
  optional), so nothing is accepted before the Office has set up.

## Tests

`server/__tests__/surfboardClearance.integration.test.ts` (real PostGIS):
options, one payment and the locks, the direct route not seeing it, a shape that
does not match, approvals in turn with numbers written back, a direct-route
officer approving without charting, a query and answer, a top-up, and closing.
Unit tests: `domain/__tests__/surfboardClearance.test.ts`, `shapeCheck.test.ts`.
