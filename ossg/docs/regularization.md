# Regularization (phase 2)

A Zonal Officer prepares a plan, the Zonal Survey Officer (ZSO) and then the
Examination Officer check it, and the Surveyor General signs it. No fee, and
Surfboard plays no part.

## Stages

| Stage                     | Who                              | May do                                                                                      |
| :------------------------ | :------------------------------- | :------------------------------------------------------------------------------------------ |
| With Zonal Officer        | Zonal Officer of the plan's area | Enter and change coordinates, upload CAD and PDF, type the name if it was not read, submit  |
| With Zonal Survey Officer | ZSO of the plan's area           | Replace CAD or PDF, approve, or return with a comment (the same as the Examination Officer) |
| With Examination Officer  | Examination Officer of the area  | Replace CAD or PDF, approve, or return with a comment                                       |
| With Surveyor General     | Surveyor General                 | Sign, or return to either earlier stage                                                     |
| Signed                    | nobody                           | The signed file is downloaded and checked by its QR code                                    |

A plan returned to the Zonal Officer passes the ZSO and the Examination Officer
again. The ZSO is a role with area coverage like the Zonal Officer's: the Super
Admin gives each ZSO their areas on the officer's screen, and a plan waits for the
ZSO of its area. Plans already with the Examination Officer when the ZSO was added
stay there.

## Rules

- **Area.** The boundary layer decides: the area with the largest overlap, then
  the lowest id. The officer responsible is the one assigned to the narrowest
  area around it (ward, then LCDA, LGA, state). Nobody else may act on it.
- **Repeated corners** are left out, not refused. A line with the same easting
  and northing as the corner before it (a closing point typed twice is the usual
  case) is dropped when the coordinates are read, and "Check coordinates" tells the
  officer which lines were left out. Saving reads the same corners, so what the
  officer sees is what is saved. A single closing point equal to the first is
  how a ring is normally closed and is not mentioned. A point that comes back
  later in the list, not next to itself, is still a shape problem and is refused as
  crossing sides. The same reading serves the Clearance Officer's plans.
- **Numbers** are given when the plan is created, inside one transaction with it.
  Changing the shape later keeps matching pillar numbers, numbers new corners and
  frees unused ones. The plan number stays, even if the area changes.
- **The name on the plan** is not asked for when the plan is made. It is read
  from the PDF's title block when the officer adds the PDF, copied as written
  (`domain/planName.ts`), by two rules, the first that reads wins:
  1. the words between "BELONG TO" (or "PROPERTY OF") and "BEING";
  2. the position: the drawings the Office makes today put each owner on a line
     of their own, in larger type than the "PLAN NO" line, just under it. Every
     such line is an owner, in the order written, joined with " & ". The first
     line that is not a name (it has figures, or is in the same small type) ends
     the list.

  Nothing is guessed: a PDF that reads like neither, or whose text has no word
  breaks, gives no name. Then the Zonal Officer types it on the plan's screen,
  and the plan **cannot be sent on without a name**. A name already there is
  never replaced by a later PDF; the officer corrects it by hand. Each reading
  or typing is in the plan's history. Until then lists show "Name not read
  yet". The location is not asked for on a plan either. Revocation reads its name
  the same way.

- **Coordinates** are projected metres in EPSG:26331 or EPSG:26332, typed, pasted
  from AutoCAD or loaded from a CSV.
- **Files** are private. Each upload is a new version with its SHA-256. The officers
  before the Surveyor General see every version, newest first. The **Surveyor General
  sees only the newest PDF and the newest CAD file**, with no trail of earlier uploads
  (`latestOfEachKind`, applied when the plan is read). The older versions are kept.

## The drawing check

Record copy verification (Surfboard's engine) runs on the server when a PDF is
uploaded and again when the plan is sent on. It compares the drawing's reference
coordinate, bearings, distances and area with the plan's coordinates, and looks
for the plan number and every pillar number. Tolerances are a setting.

A drawing may write a pillar short and say so in a note, for example
`ALL "RG" PILLARS ARE PREFIXED "PB"` (single, doubled or curly quotes): `PBRG8511`
is then accepted when the drawing shows `RG8511`. Only the series the note names
is accepted short; without the note the full number is needed
(`missingNumbers` in `domain/verification.ts`).

| Result       | Means                                               | Sent on?                   |
| :----------- | :-------------------------------------------------- | :------------------------- |
| Passed       | Everything found and within tolerance               | Yes                        |
| Failed       | Something missing or different; the screen lists it | No                         |
| Needs review | The PDF has no readable text (a scan)               | Yes, for a person to check |

## The plans lists

**Waiting for me** and **All plans** (the same two tabs for Revocation) work without
opening each plan.

**Waiting for me** shows each plan whole, as its own page shows it: the parcel and
pillar table, the drawing files, the check result, the history and the buttons that
send it on, return it or (for the Surveyor General) sign it. It is laid out like the
charting cards in Surfboard's officer panel, one card per plan, with an **Open on its
own page** link on each. An action on a card works as on the page, and a plan that
moves on leaves the tab. This tab has no list or grid switch.

**All plans** keeps the list (or grid). Each row shows the plan number, the name, the
area, the stage and the drawing's last check ("Drawing passed 98%", "failed", "needs
a look", "not checked", "(out of date)" when the plan changed after it), with these
buttons:

| Button               | Where                   | Does                                                                    |
| :------------------- | :---------------------- | :---------------------------------------------------------------------- |
| View PDF             | All plans               | Opens the newest drawing in a pop-up on the same page (see below)       |
| Download CAD         | All plans               | Saves the newest CAD file                                               |
| Download signed copy | All plans, once signed  | Only for the roles that may download a signed plan                      |
| View on map          | All plans               | Opens the map viewer on that plan (`?plan=`), zoomed and its popup open |
| View check           | All plans, once checked | Opens the full result under the row (see below)                         |
| Check and send       | All plans, first stage  | Asks "Send ... to ...?", then checks the drawing and sends it on        |
| Approve and send on  | All plans, later stages | The same question, then approves and sends it on                        |

**View PDF** never opens another tab. A drawing opens in a pop-up over the page (the
browser's own PDF viewer in a frame, so the officer can page, zoom, search and print),
fitted to the page to begin with, with **Download** and **Close** at the top (Escape
also closes it). It is the same on a plan's own page and on a card, where the PDF's
**Download** link became **View PDF**; the CAD file still downloads. The link behind
it works for five minutes and is made when the pop-up opens.

- The Surveyor General signs on the plan's own screen, where the signature and the
  drawing are seen: there is no signing button on a row.
- A send from a row is the same call as the plan's own button, with the version the
  row was loaded at, so a plan that changed meanwhile is refused. If the drawing
  fails the check the plan is not sent and the row says so.
- **The lists update by themselves.** They load again every 15 seconds while the
  tab is showing, when the tab comes back and when the connection returns, and at
  once after a send. A plan another officer sends on, returns or signs appears or
  leaves without a reload; a load that finds nothing new changes nothing on screen,
  and a failed one leaves the last list in place and says so. The sidebar's counts
  load again each time the list changes.

### The check, as Surfboard shows it

The result of the drawing check (on the plan's screen and under a row) reads as
Surfboard's record copy result does: a verdict (**VERIFIED - PASS**, **NEEDS REVIEW**,
**NOT VERIFIED - FAIL**) with the overall match, the traverse drawn with each side
green where the drawing agrees, red where it does not and grey where it was not
found, the reference coordinate and the corner it matched, a table of every leg
(bearing and distance from the plan's coordinates beside those written on the
drawing, with a tick), a confidence bar for each leg (green from 95, amber from 80,
else red), the area, and the issues. The detail is kept with each check
(`OssgVerification.details`, `domain/verificationDetails.ts`); a check made before it
was kept shows the verdict, the match and the issues only, until the drawing is
checked again.

## Approving and returning

- The ZSO and the Examination Officer approve or return. Approving checks the
  drawing again, so a replaced file that fails cannot go on. Each may return a plan
  one step: the ZSO to the Zonal Officer, the Examination Officer to the ZSO.
- The Surveyor General returns to the Zonal Officer, the ZSO or the Examination
  Officer.
- A return needs a comment. The plan is marked "Returned", comes first in the
  queue of whoever holds it, and they are told.
- The Super Admin keeps a list of saved comments (Settings); an officer picks from
  it and may edit the text before returning.

## Signing

- Only the Surveyor General, from their own account. The password is not asked for
  to begin with: the Super Admin can turn **Ask for the password when signing** on
  in Settings as extra security. While it is on, the Surveyor General types their
  password again for every plan, and five wrong passwords in 15 minutes stop further
  tries. While it is off nothing but the click signs, and a signed plan cannot be
  changed.
- The Super Admin adds the signature (Signatures page): image, name, designation
  and the day it takes effect. It is never changed: a newer one replaces it.
- The drawing's one page is drawn at 300 DPI, the signature, a QR code and the
  writing under the signature are drawn onto it at the positions in Settings, and
  that picture is the signed PDF.
- Under the signature, four lines: the name, the designation, the state ("Lagos
  State") and the date written as "December 11, 2026" (by the clock in Lagos). The
  lines share one left edge and the block sits in the middle of the signature's
  box. The size follows the box and is reduced so the longest line fits its width
  and the last line ends above the foot of the sheet. The writing is in Liberation
  Serif, the licence-free twin of Times New Roman (same letter widths; Times New
  Roman itself cannot be shipped with the platform), the name in bold.
- Recorded with it: the name and designation that day, the time, and the SHA-256
  of the signature image, the source drawing and the signed file. The date printed
  and the time recorded are the same moment.
- The Examination Officer and the Surveyor General download it.

## The public page

`/verify/{id}`, the address in the QR code, with no sign-in. It shows the plan
number, the name on the plan, the area, the signing date, the Surveyor General's
name and the parcel on a map (which can be hidden). Nothing else: no files, no
contacts, no list. 60 requests in 5 minutes from one address.

## Maps

- **Map viewer** (`/ossg/regularization/map`): every Regularization plan, whatever
  the officer's area. Grey with Examination, blue with the Surveyor General,
  green signed, red returned.
- Each plan has Show map / Hide map.
- Plan number and stage appear on a parcel when zoomed in, pillar numbers when
  zoomed in further. A label that would cover another is left out until the map
  is closer. Pressing a parcel in the viewer opens it.
- Basemaps (Google Roadmap, Satellite, Hybrid, Terrain, OpenStreetMap), the Lagos
  shift, search for a plan or a place and full screen: see
  [`map-viewer.md`](map-viewer.md).

## Choices made where the plan was silent

Change any of these by saying so.

- One Regularization covers **one parcel**, so it has one plan number.
- Only officers with a Regularization role can open these plans. The Super Admin
  needs a role too.
- Every Regularization officer can read every plan; acting is by area.
- Changing the coordinates clears the earlier verification result.
- A scanned PDF can be sent on, marked for review, rather than being blocked.
- Surfboard warns when the reference coordinate is not on the first corner; OSSG
  does not treat that as a failure.
- Both a CAD file (DWG or DXF) and a PDF are needed to send a plan on.
- A drawing that fails the check cannot be approved either.
- Saved comments are one list for everyone, kept by the Super Admin. Officers do
  not keep their own.
- When nobody can take a plan at the next stage, the Super Admins are told.
- Signing happens while the Surveyor General waits, not in a background job (the
  hosting plan has none that runs on demand).
- A plan still with the Zonal Officer is on the map as a grey outline, so it can
  be told from a plan that has been sent on.
- The viewer draws the newest 2,000 plans.
- A drawing of more than one page cannot be signed.
- A very large sheet is drawn coarser than 300 DPI (60 million pixels at most).
- The writing under the signature needs room below the signature box. If the box is
  low on the sheet the writing is made smaller; if it is at the very foot it moves up
  over the box. Set the box with room under it.

## Built in five pieces

1. Zonal Officer: coordinates, area, numbering. **Built.**
2. Documents, record copy verification, submission. **Built.** Uploading straight
   to the real bucket has not been tried: its CORS rules must allow `PUT`.
3. Examination and Surveyor General returns, saved comments. **Built.**
4. Signing, signature profiles, the signed PDF and the public page. **Built.**
   Placement has not been tried on a real survey sheet.
5. Maps. **Built.**
