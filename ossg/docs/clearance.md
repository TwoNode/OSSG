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
   pillar number.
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

## Linking to Surfboard

A surveyor who later adds the plan in Surfboard is linked to it by [`link-back.md`](link-back.md).

## Not here yet

- A Clearance map viewer: each plan has Show map; the viewer of all Clearance
  plans comes with phase 5.
