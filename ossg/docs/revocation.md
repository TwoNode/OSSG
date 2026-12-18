# Revocation (phase 4)

A plan prepared and approved inside the Office. Despite the name it cancels
nothing: no plan, pillar or certificate is revoked, and no number is made. The
pillar numbers and the plan number come from offline work. No fee, and Surfboard
plays no part.

It runs on the same plan records as [Regularization](regularization.md)
(`OssgCase`, with `service`), so files, the drawing check, returns, signing, the
public page and the map work the same way.

## Stages

| Stage                     | Who                   | May do                                                                                        |
| :------------------------ | :-------------------- | :-------------------------------------------------------------------------------------------- |
| With Revocation Officer 1 | Officer 1 of the area | Enter and change the pillar table, correct the name and plan number, upload CAD and PDF, send |
| With Revocation Officer 2 | Officer 2 of the area | Approve, or return to Officer 1                                                               |
| With Director Cadastral   | Director Cadastral    | Approve, or return to Officer 2                                                               |
| With Surveyor General     | Surveyor General      | Sign, or return to any earlier stage                                                          |
| Signed                    | nobody                | Officer 2, Director and Surveyor General download it                                          |

A returned plan passes every later stage again.

## The pillar table

- Officer 1 pastes AutoCAD text or loads a CSV. A fixed reader turns it into one
  row per corner: pillar number, easting, northing
  (`parsePillarTable` in `domain/revocation.ts`).
- A number it cannot find is left empty to be typed. **Try reading with AI**
  appears then: it sends the pasted text to the AI service, keeps only rows whose
  coordinates are really in the text, and is limited to 30 an hour for an officer.
- The officer can correct any cell, then ticks that they have checked the table.
  The server saves nothing without that confirmation and a number for every corner.

## Flags

Offline numbers are stored apart (`OssgOfflinePillar`) and never enter the
register. Two things are flagged for a person to look at, against the register and
every other Revocation plan, and nothing is merged or changed:

- the same corner has a different number;
- the same number is at different coordinates.

The tolerance is the pillar matching setting. Coordinates are compared only within
one coordinate system. Flags are worked out each time the plan is opened.

## The name, the plan number and the drawing

- The new-plan page asks only for the pillar table. The **name** and the **plan
  number** are read from the PDF when Officer 1 adds it, as written on the drawing:
  the owners' names stand on lines of their own, in larger type, under the line
  `PLAN NO: …`, and the number is what that line carries (spaces round a "/" are
  closed: `LS / D / RG / LA 538` becomes `LS/D/RG/LA 538`). Two owners are joined
  with " & ". Where the drawing does not show the number plainly, the AI service
  is asked if the host has one.
- Nothing is guessed. Where a value cannot be read, Officer 1 types it on the
  plan's screen while the plan is with them. A name or number already there is
  never replaced by a later PDF. A plan cannot be sent on without a name and a
  number. Location is not asked for.
- The drawing check compares the shape (reference coordinate, bearings, distances,
  area) and **the pillar numbers**, as Regularization does, including a short
  number under a prefix note (see [Regularization](regularization.md)). The plan
  number is **not** checked: it comes from the drawing, so there is nothing to
  check it against.

## Choices made where the plan was silent

Change any of these by saying so.

- One Revocation covers **one parcel**.
- Only officers with a Revocation role (or Surveyor General) can open these plans.
  Every one of them can read every plan; acting is by area for Officers 1 and 2.
- Two Revocation plans may carry the same plan number: it is an offline number, so
  nothing is refused.
- A number on two corners of one plan is flagged, not refused.
- Only Officer 1 puts files on a plan. A later officer who wants another file
  returns it.
- Revocation has no "date of plan" field.
- On the map: grey outline with Officer 1, grey with Officer 2, orange with the
  Director, blue with the Surveyor General, green signed, red returned.

## Not tried

The AI service itself (tests use a stand-in), a real survey sheet, and staging.
