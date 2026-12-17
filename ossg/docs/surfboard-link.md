# The link to Surfboard

Surfboard (TwoNode's survey-plan product, a different repository and database)
and OSSG talk over two signed HTTP APIs. This page is the contract. OSSG's side
is tested against `server/__tests__/fakeSurfboard.ts`. Surfboard's side of the
partner API (`/api/v1/partner/ossg/*`, the holds and the locks on its write paths,
the call to `/link`) is built in the TwoNode repository, in `surfboard/clearanceLink/`
(its own page: `docs/ossg-link.md` there), and so are the surveyor's pages
(`/surfboard/dashboard/clearance/*`, with routes that sign and forward). OSSG was
removed from TwoNode on 2026-12-16
([`../../docs/move-from-twonode.md`](../../docs/move-from-twonode.md)). Emails to a
surveyor about an application link to that page at `SURFBOARD_API_URL`, so it must be
Surfboard's public address.

## Signing

Every request carries `X-OSSG-Timestamp` (milliseconds since 1970) and
`X-OSSG-Signature`: the hex HMAC-SHA256 of the text below under the secret for
that direction. The receiver refuses a timestamp more than five minutes away, and a
signature that does not match (compare in constant time). Answers are the usual
`{ "success": true, "data": ... }` or `{ "success": false, "error", "code", "details" }`.

| Direction        | Secret                  | Signed text                                                         |
| :--------------- | :---------------------- | :------------------------------------------------------------------ |
| OSSG → Surfboard | `SURFBOARD_LINK_SECRET` | `timestamp.METHOD.path.body` (path without query)                   |
| Surfboard → OSSG | `OSSG_PARTNER_SECRET`   | `timestamp.METHOD.path\|surveyorId.body` and header `X-Surveyor-Id` |

A staging Surfboard behind Vercel's sign-in wall also needs its Vercel bypass secret:
OSSG adds it as the header `x-vercel-protection-bypass` when `SURFBOARD_PROTECTION_BYPASS`
is set (nothing is added otherwise). It lets the call past Vercel; it does not replace
the signature, which Surfboard still checks.

The two secrets differ, so a leak of one does not let the holder act as the other
side. Code: `host/surfboardClient.ts` (OSSG → Surfboard) and `server/surveyorRoute.ts`
(Surfboard → OSSG). Errors Surfboard returns are mapped back: 400 `VALIDATION_ERROR`
→ a validation error with its `details`, 404 → not found, 409 → a conflict with
Surfboard's message (shown to the surveyor), anything else or no answer → "The
surveyors' portal is not answering" (503).

## OSSG → Surfboard: `{SURFBOARD_API_URL}/api/v1/partner/ossg`

| Call                                                                                                  | Used for                                                                                                                                                                                | Answer (`data`)                                         |
| :---------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| `POST /plan-numbers/check` `{number}`                                                                 | An official number must not be one a surveyor typed (any plan, deleted ones included; compare by stored form and normalized key)                                                        | `{taken}`                                               |
| `GET /surveyors/by-surcon?number=`                                                                    | Direct Clearance: fill in a surveyor. Case-insensitive, `_` is a literal                                                                                                                | `{name,email,company,phone}` or `null`                  |
| `GET /surveyors/{userId}`                                                                             | The applicant's name, email and SURCON (the placeholder `SURCON_xxxxx` counts as none)                                                                                                  | `{name,email,surconNumber}` or `null`                   |
| `GET /surveyors/{userId}/holds`                                                                       | Surfboard's own account-closure rule                                                                                                                                                    | `{open}` (Surfboard may use its own table)              |
| `POST /receipts/check` `{userId,lasgReceiptUrl,remitaReceiptUrl,label,amount,tolerance,revenueCode?}` | The receipt pair check a Certificate of Deposit uses. Throws a validation error naming the field                                                                                        | `{remitaData:{rrr,amountBeforeFee},rrrUsedInSurfboard}` |
| `POST /plans/read` `{ids}`                                                                            | The plans of an application, as they are now                                                                                                                                            | rows (below)                                            |
| `POST /plans/for-application` `{userId,search}`                                                       | The surveyor's own plans and layouts shared with them, newest first, at most 200                                                                                                        | rows                                                    |
| `POST /plans/file-link` `{stored,fileName}`                                                           | A five-minute link to a stored file (only paths OSSG kept in a snapshot)                                                                                                                | `{url}`                                                 |
| `GET /holds`                                                                                          | `scripts/reconcile-holds.ts`                                                                                                                                                            | `[{applicationId}]`                                     |
| `POST /holds` (below)                                                                                 | Submit                                                                                                                                                                                  | `{}`                                                    |
| `DELETE /holds/{applicationId}[?unspent=1]`                                                           | Free the plans (saving failed, or the Super Admin closed it). The payment reference stays spent unless `unspent=1` (the application was never saved). 409 once approved. Safe to repeat | `{}`                                                    |
| `PATCH /holds/{applicationId}` `{state}`                                                              | `QUERIED` (the surveyor may edit the plans to answer) or back to `SUBMITTED`                                                                                                            | `{}`                                                    |
| `POST /holds/{applicationId}/payments` `{rrr}`                                                        | A top-up reference: spent, so refuse it for a batch. 409 if already used                                                                                                                | `{}`                                                    |
| `POST /plans/{planId}/link` `{surveyorUserId,clearanceNumber,planNumber,pillarLabels\|null}`          | Link-back (`link-back.md`): mark a plan cleared by the direct route as CLEARED. 409 if it is not theirs, held, already cleared, or another plan has the number. Safe to repeat          | `{}`                                                    |
| `POST /holds/{applicationId}/complete` `{plans:[{planId,planNumber,pillarLabels}]}`                   | Approval: write the official numbers, mark the plans CLEARED. Safe to repeat for the same application (latest numbers win). 409 if another plan holds a number                          | `{previous:{planId: oldPlanNumber}}`                    |

**A plan row**: `id, planNumber, surveyTitle, planType, deededArea, ownerId,
deleted, status, redCopyStatus, sharedWith[], geometry, pillars, pdfFiles[],
cadFiles[], ward, lcda, lga, inOpenTransfer, updatedAt` (ISO string). `pillars` are
`{easting,northing,pillarNumber,...}` as Surfboard keeps them; `inOpenTransfer` is
true while a plan transfer is open.

**`POST /holds`** `{applicationId, surveyorUserId, layout:{id,updatedAt}, plans:[{id,updatedAt}], rrr}`.
In **one** Surfboard transaction: lock the rows `FOR UPDATE`; refuse (409) if a plan's
`updatedAt` is not the one given, a plan is already in a hold or cleared, a plan is
in an open transfer, or the `rrr` was used (a batch, a query fee or another hold);
then record the hold: the plans become `SUBMITTED`, the layout `LAYOUT` (many holds
may share a layout), and the `rrr` spent. The row is idempotent for the same
`applicationId`.

### What Surfboard refuses while a plan is held

OSSG chooses the lock (`domain/surfboardClearance.ts`, `lockRefuses`); Surfboard
applies it on its write paths (edit, delete, share, unshare, transfer, Certificate
of Deposit submit, account closure, and for CLEARED a fixed number and shape):

| Lock        | Refused                                                                                    |
| :---------- | :----------------------------------------------------------------------------------------- |
| `SUBMITTED` | everything                                                                                 |
| `QUERIED`   | everything except editing                                                                  |
| `LAYOUT`    | edit, delete, unshare, transfer (sharing and a CoD submit stay open)                       |
| `CLEARED`   | nothing, but number, pillar numbers and shape stay fixed; its PDF and CAD files may change |

## Surfboard → OSSG: `{OSSG}/api/v1/partner/surfboard/clearance`

Called by Surfboard's server on behalf of a signed-in surveyor (Surfboard checks the
session, the subscription and CSRF; OSSG trusts `X-Surveyor-Id`). They are the
handlers the surveyor's screens used to call directly:

| Call                            | Does                                                                                                                                  |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /options?search=`          | The plans, layouts, locks, fees notice, readiness blockers                                                                            |
| `POST /preview`                 | Check and price an application, saves nothing                                                                                         |
| `POST /` `{...input, receipts}` | Pay and submit                                                                                                                        |
| `GET /?page=`                   | The surveyor's applications                                                                                                           |
| `GET /{applicationId}`          | One application                                                                                                                       |
| `POST /link` `{planId}`         | Is this plan one the Office cleared directly? (`link-back.md`) Links it and answers `{linked,...}` or `{linked:false,reason,message}` |
| `POST /{applicationId}/answer`  | Answer a query (with a top-up receipt when the fee rose)                                                                              |

The surveyor's screens (list, apply, one application) are Surfboard's. Their code,
now lives in Surfboard's repository. `handoff/surfboard-screens/` is the old starting
point, written against OSSG's UI kit, and is not used.

## Failure rules

- A failure **before** the hold leaves nothing anywhere.
- A failure **after** the hold and before the application is saved releases the
  hold. If the release itself fails the plans stay locked (the safe side);
  `scripts/reconcile-holds.ts` lists holds with no open application and releases
  them with `--apply`.
- Approval and closing call Surfboard **inside** the OSSG transaction, so a refusal
  or a timeout saves nothing here and the officer asks again. If OSSG's commit then
  fails after Surfboard accepted (rare), asking again is safe: `complete` and
  `DELETE` repeat without harm.
- Surfboard down: the apply screen and submit say "The surveyors' portal is not answering";
  officers can still read applications, which are OSSG's own rows and snapshots.
