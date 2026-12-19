# Direct Clearance

A Clearance of pillars and plan numbers that a Clearance Officer prepares and
approves alone, with no Surfboard application, payment check, Layout Plan or
charting. Built as phase 3; the Surfboard route is [`surfboard-clearance.md`](surfboard-clearance.md).

## Who

A **Clearance Officer with "direct route" switched on** (Officers screen). With
the switch off there is no access. A draft is seen only by the officer who
started it; once approved, every direct-route officer and the Super Admin can
read it.

## Steps

1. **Surveyor.** The SURCON number is the only required field. "Fill in details"
   copies name, email, company and phone from Surfboard when it knows the number,
   without saying where from. Each look is logged and limited to 30 in 15
   minutes per officer.
2. **Receipt** (PDF, PNG or JPEG, up to 10 MB). Nothing about it is typed or
   read. One file serves one Clearance: the same bytes are refused elsewhere.
3. **Plans**, one at a time (up to 50): property type (Plot or Apartment) with
   Block and Plot or Floor and Unit, coordinate system, coordinates, then the CAD
   file and the PDF drawing. A warning shows when every corner already has a
   pillar number. **The name on the plan** is read from the PDF as soon as it is
   added (see "The name on a plan" below) and is needed before approval.
4. **Approve.** Pillar numbers (Clearance series), plan numbers and the
   Clearance Number (the prefix and 8 random characters) are given in one
   transaction, or none are.
5. **Result sheet.** A plain printable A4 sheet: the crest and office, the
   Clearance Number and approval date, the surveyor, and for each plan its number,
   a picture of the parcel on Google hybrid imagery, and each pillar number with
   its coordinates. It ends with a line for the officer to sign and one for the
   office stamp. Each plan takes about a page.

   **From the list.** Each approved Clearance on the Direct Clearance list has a
   **Download result sheet** button. It opens the sheet in a new tab, waits for the
   map pictures to arrive (up to eight seconds), and opens the browser's print
   window, where choosing "Save as PDF" makes the file (the sheet's page also has a
   **Print or save as PDF** button). The sheet is built in the browser, so this is
   the browser's own PDF, not one made on the server. The list loads again by
   itself every 15 seconds, so a Clearance approved in another window appears
   without a reload.

   **By email.** When the Clearance is approved the surveyor is emailed, if the
   officer typed their email (or the lookup found it): the Clearance Number, each
   plan's number and pillar numbers, and a **Download the Result sheet** button.
   The button opens `/result/{id}?t=…` on this site. That page needs no sign-in:
   the link carries a keyed hash of the Clearance's id (`server/resultLink.ts`,
   keyed with the server's `JWT_SECRET`), so it cannot be guessed and nothing is
   stored. It answers only for an approved Clearance, shows the same sheet, and
   opens the print window as the list's button does. A wrong link and an
   unapproved Clearance give the same "does not open a Result sheet" answer. The
   page sends no referrer, so the link is not passed on to the map tile servers.
   Without `JWT_SECRET` no link is made and the email goes without the button. The
   mail is best effort: the officer can still print the sheet from the list.

   **Printing and the phone drawer.** Everything around the sheet (sidebar,
   header, toasts, and the dim layer behind the phone drawer) is left off paper.
   The dim layer matters: it is hidden on desktop widths only, and a printed page
   is narrower than that, so once an officer had opened the drawer (the browser
   remembers it) every printed page came out blank. `SidebarBackdrop` now carries
   `print:hidden`, and a test pins it.

## The name on a plan

Every plan has the **name on the plan**, written as it stands on the PDF. It is
not typed when the plan is made: it is read from the title block of the plan's
PDF (the same reader Regularization uses, `services/planName.ts`) when the PDF is
added. A name already there is never replaced by a later PDF. A PDF that cannot
be read (a scan) leaves it empty, and the plan card shows a **Name on plan N** box
to type it in. A plan with no name stops approval ("Plan 1 needs the name on the
plan. It is read from the PDF; type it if the PDF could not be read."). The name
is on the Result sheet and in the audit log. For an application from Surfboard
the name is read from the PDFs the surveyor submitted when the Clearance Officer
approves ([`surfboard-clearance.md`](surfboard-clearance.md)).

## Changing an approved plan

After the numbers are given, a Clearance Officer (or the Super Admin) can correct
a plan under its Clearance, on both routes: **Change this plan** on the plan.
They may change the name on the plan, the property type (Plot or Apartment), the
values the plan number asks for, and the coordinates. **Check the change** shows
what saving would do and saves nothing; **Save the change** then does it in one
transaction (it needs the Clearance as it was read, so a change made meanwhile is
refused). The **Result sheet** then shows the new numbers and can be printed
again. Every change is audit-logged with the old and new values.

- **The plan number is not issued again.** Its counter stays; only the parts that
  depend on what changed are written again, in the format the settings give now.
  Plot to Apartment changes the two officer-typed parts (for example
  `ZL/D/SN/WE/1/3/7` becomes `ZL/D/SN/WE/1/2/5`); a coordinate change into
  another LGA or LCDA changes the area abbreviation; a name change alone changes
  nothing. A number already used by another plan is refused.
- **Pillar numbers follow the corner's position** ([`platform.md`](platform.md),
  "Pillar register"): the same number of corners keeps every number, the pillar
  moving to the new place; fewer corners leave the last numbers unused (reserved,
  never given again); more corners get new numbers. A corner that lands on a
  pillar the register already has takes that number. A pillar another plan also
  stands on is never moved. The check lists, for each corner, "Keeps", "moves
  here", "Already" or "New number", and unused numbers are named.
- **Fees are not worked out again.** The fee stored at approval stays, whatever
  the new area is.
- **An application from Surfboard** also has its numbers written to the
  surveyor's plans through Surfboard's `complete` call, before the change is
  saved: if Surfboard refuses, nothing is saved. Once the coordinates have been
  changed the plan's pillar numbers are no longer written to Surfboard (the
  corners are no longer the surveyor's own pillars), only its plan number. The
  surveyor is not emailed; the officer prints the new Result sheet.

## The picture of the parcel

The picture is made in the browser from the same Google tiles Surfboard's map
uses, with the parcel drawn over them (`domain/snapshot.ts`,
`web/components/map/ParcelSnapshot.tsx`). It is not stored. It follows
Surfboard's coordinate shift for Lagos, so the pillars line up with the imagery;
the printed coordinates are never shifted.

Those tiles are fetched without a Google Maps key, as Surfboard does. Google's
terms expect one of its own APIs; if the office wants that, Static Maps (a key,
billed per picture) replaces the tile address in that one component.

## The Super Admin's report

`/ossg/admin/clearances` lists every approved direct Clearance with its officer,
surveyor, area, the fee the table gives, the receipt to compare with it, and a
note when a plan had a number on every corner already.

A mistyped SURCON number can be corrected afterwards by the officer who made the
Clearance, or the Super Admin; the old and new numbers are logged.

## Choices made where the plan was silent

Change any of these by saying so.

- A draft can be saved and finished later, and discarded with its files.
- Plan numbers need the state's and the LGA's abbreviations: without them approval
  is refused and nothing is numbered. An LCDA's abbreviation is optional; without
  it the LGA's is printed.
- The record copy verification is not run on a direct Clearance (the plan asks
  for it in Regularization and Revocation).
- The fee is worked out and stored at approval, with the fee table's version.
  It is not printed on the result sheet.
- Every approved direct Clearance is readable by all direct-route officers.
- A change to an approved plan keeps its plan number counter and a pillar's
  number by position (see "Changing an approved plan"). Decided with the
  maintainer on 2026-12-19.

## Linking to Surfboard

A surveyor who later adds the plan in Surfboard is linked to it by [`link-back.md`](link-back.md).

## Not here yet

- The Clearance map (`/ossg/clearance-applications/map`) draws every approved
  direct Clearance, for a direct-route Clearance Officer and the Super Admin: see
  [`map-viewer.md`](map-viewer.md).
