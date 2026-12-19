# What the OSSG platform does

Built so far: officers, roles, areas, settings and the audit log (phase 0), the
pillar register and numbering (phase 1), Regularization (phase 2), direct
Clearance (phase 3), Revocation (phase 4) and Clearance through Surfboard
(phase 5, [`surfboard-clearance.md`](surfboard-clearance.md)). The Certificate of
Deposit card opens the existing Surfboard screens.

Which pages each role opens: [`access.md`](access.md).

## Words on the screen

The product name Surfboard is **not written** anywhere an officer, a surveyor or a
visitor reads: pages, headings, messages, notifications and the front page say "the
surveyors' portal", "your application" or nothing at all. It stays in code, in the
API addresses (`/api/v1/ossg/surfboard-clearance`), in error codes, in settings names
and in these documents. The pages an officer opens are called
`/ossg/clearance-applications`; the old address `/ossg/surfboard-clearance` forwards
to it (`next.config.mjs`), because notifications saved earlier still link there. When
you add text, keep it out of the words people read.

## Addresses

One deployment answers several addresses; `proxy.ts` (the rules are in
`domain/frontDoor.ts`) decides what each one does. It does nothing unless
`OSSG_ROOT_DOMAIN` is set, so staging, previews and local runs are plain sites.

| Address                                                    | What it is                                                                                                                                                                                                              |
| :--------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lagos.surveyorgeneral.org`                                | Lagos's own address: the platform, and the one used for everything about Lagos (`BASE_URL`, the QR codes, the emails). Opening a page here stores the state.                                                            |
| `www.surveyorgeneral.org`                                  | The front door: only the landing page. A visitor whose state was stored goes on to that state's landing page. Any other path goes to the state with the path and query kept (Lagos, while it is the only one taken on). |
| `surveyorgeneral.org`                                      | Forwards to `www` (Vercel's domain redirect, 307). Vercel applies it once production is deployed.                                                                                                                       |
| `staging.surveyorgeneral.org`, `*.vercel.app`, `localhost` | Left exactly as they are: the front door never touches another address.                                                                                                                                                 |

**The stored state** is a cookie, `ossg_state`, that holds a state's address label
and nothing about the person. It is set for `.surveyorgeneral.org` for a year when a
page is opened at a state's address, so the front door can read it. It is checked on
every read, against the states of Nigeria (`domain/states.ts`: the 36 states and the
Federal Capital Territory) and against the states taken on; a value that is neither is
ignored.

**The states taken on** are the variable `OSSG_ONBOARDED_STATES`, a comma separated
list (`lagos`); Lagos if it is not set. Each entry is checked against the states of
Nigeria, and an entry that is not one is left out with a warning in the log, so a typo
cannot open an address. It is a variable rather than a database table because taking
on a state also needs its own address, deployment and database, all done at deploy
time, and nothing on the Settings screen would change them. With a second state the
landing page will need a way to choose one; it is not built, because only Lagos is on.

## The front page

`/` is a single public page (`web/screens/LandingScreen.tsx`): the Office's seal in
the middle and the four services around it as four cards, and nothing else. A card
goes straight to its sign-in. Clearance, Regularization and Revocation go to the
officers' sign-in (`/ossg/login`), which is the same page for all three. Certificate
of Deposit has not moved to this platform, so its card opens the sign-in of the MDA
screens, at `NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL`; if that is not set the card is
shown but is not a link. There is no link to the surveyors' portal on this page.
The seal turns slowly in rings with a light behind it and the cards rise in; all of
that stops for a visitor whose device asks for less motion. The page needs no
sign-in, asks for nothing and shows no data, so it is built once and served as it
is. The wording is only what the platform does today: change it there when a service
changes. Like the rest of the site it is kept out of search engines
(`next.config.mjs`).

The tab icon is the middle of the seal (the compass and the instrument, without the
ring of writing, which cannot be read that small) on a white rounded square. It is
three files in `app/`: `favicon.ico` (16, 32 and 48 pixels), `icon.png` (512) and
`apple-icon.png` (180, for a phone's home screen). Next adds the tags for them by
itself. To change the icon, replace those three files.

## Officers and roles

Officer accounts are separate from every other account in other products. A Super
Admin creates them; there is no self-registration. A new officer is emailed a
link to set a password, valid for 72 hours, and can be sent another.

One officer may hold several roles: Clearance Charting Officer, Clearance
Officer, Zonal Officer, Zonal Survey Officer (ZSO), Examination Officer, Revocation Officer 1 and 2,
Director Cadastral, Surveyor General. Super Admin is a separate switch. A
Clearance Officer may also be allowed the direct route (approval without
charting).

- What an officer may do is read from the database on every request, so a change
  takes effect at once.
- Switching an account off ends its sessions and frees its areas.
- There is always at least one active Super Admin, and nobody can switch off or
  demote themselves. The first is made on `/ossg/setup`, with the `SETUP_TOKEN`
  setting; that page works only while there is none.
- A session lasts one day.
- What waits for an officer is shown as an amber count on the sidebar entries and
  on the Services cards: Regularization and Revocation show the plans at a stage
  the officer acts on (the total of their "Waiting for me" list); Clearance
  applications shows the applications where it is the officer's turn to approve
  (not the ones they approved already, nor those waiting for the Charting
  Officer). Nothing is shown for zero, and "99+" above 99. Direct Clearance has no
  queue, so no count. The counts load with the page, again on every page change,
  when the tab comes back and each minute (`GET /api/v1/ossg/waiting`).
- Opening a page without being signed in sends the officer to the sign-in page, and
  signing in brings them back to that page, with its query (`loginUrlFor`, which puts
  it in the address as `post_login_redirect_url`). The start page, the sign-in pages
  and anything outside the platform are not places to come back to: they go to the
  start page for the officer's role. The sign-in page follows only a plain path on
  this site (`lib/auth/safeReturnTo.ts`): an address on another site, a `//` or a
  `/\` start, or a control character is ignored. A session that ends while a page is
  open does not move the officer; the next screen that needs the server shows its error.

## Areas

Zonal, Examination and Revocation roles are tied to areas. Areas (state, LGA,
LCDA, ward) are loaded from the boundary layer; loading again adds only what is
new. In one role, an area belongs to one officer at a time. Assigning an LGA to
one officer and a ward inside it to another is allowed.

Abbreviations are typed in on the Areas screen and are used in plan numbers. The
state and every LGA must have one. An LCDA's is optional: where it has none, its
plan numbers print the LGA's. A ward's own abbreviation is not used in numbers. No
two LGAs or LCDAs in a state may share one, nor two wards under one parent.

## Settings

Saving adds a new version; old versions are kept. A save is refused if someone
else saved first.

| Key                       | What it is                                         | Starting value                              |
| :------------------------ | :------------------------------------------------- | :------------------------------------------ |
| `clearance.fees`          | Clearance and Charting fee by area                 | Sample table                                |
| `clearance.revenueCode`   | Revenue code                                       | Placeholder, must be set                    |
| `clearance.numberPrefix`  | Start of the Clearance Number                      | `LS/CL/`                                    |
| `numbering.pillar`        | Pillar number prefixes and starts                  | `PBSN`, `PBRG`                              |
| `numbering.plan`          | The three plan number formats                      | See the screen                              |
| `matching.tolerance`      | How far two pillars may differ and still match (m) | 0.25                                        |
| `verification.tolerances` | How close a drawing must be to the coordinates     | Surfboard's values                          |
| `comments.reusable`       | Comments offered when returning a plan             | None                                        |
| `signing.placement`       | Where the QR code and signature go                 | Measured from the sample plan               |
| `signing.requirePassword` | Ask the Surveyor General for the password to sign  | Off                                         |
| `verification.baseUrl`    | Address printed in QR codes                        | `https://lagos.surveyorgeneral.org/verify/` |
| `text.paymentNotice`      | Warnings shown before payment                      | Draft wording                               |

The Settings screen lists what is still missing before real applications can be
accepted. It also warns while the public verification address is still its
starting value and nobody has confirmed it, because that address goes into the QR
code of every signed plan and cannot be changed on a plan already signed. Saving
it, or pressing Confirm on the unchanged value, clears the warning. The warning
does not stop applications.

**The signature box** (`signing.placement`) also decides where the writing under the
signature goes: the name, designation, state and date, written below the box. Leave
room for four lines under it (ossg/docs/regularization.md, Signing).

**Fees.** The area is rounded up to a whole square metre. Rows must follow on
without gaps or overlaps. Past the last row, each further block adds the step
amounts. A CSV (`from-to,clearance,charting`) fills the rows; nothing is saved
until Save is pressed.

## Pillar register

One register for each state, shared by Clearance and Regularization, so a corner
numbered by either service is found by the other. Nothing is added by hand: a
number is given when a plan is approved (from phase 2).

- A corner matches a registered pillar when both the easting and the northing are
  within the tolerance, compared to the millimetre, in the same coordinate
  system. The original coordinates are used, never the shifted Lagos ones.
- Two corners of one plan within tolerance share one number.
- A corner that matches several registered pillars stops the approval until an
  officer picks one.
- One plan is numbered at a time in a state, inside the approval's own database
  transaction. A failed approval uses no number.
- A returned Regularization with a new shape keeps the numbers that still match,
  numbers the new corners and frees the ones no plan uses. Freed numbers are
  given first, lowest first. Clearance numbers are never freed.
- **A plan changed after approval** (Clearance only, [`clearance.md`](clearance.md)
  "Changing an approved plan") is numbered again by position: a corner that
  matches a registered pillar takes its number; any other corner takes the number
  the plan had at the same position, and that pillar moves to the new place. So
  the same number of corners keeps every number. A shorter plan leaves the last
  numbers unused (they stay reserved: Clearance numbers are never freed). A
  longer plan gets new numbers for the extra corners. A pillar another plan also
  stands on is never moved.
- Widening the tolerance changes new matching only. The Register screen lists
  pillars that are now within it of each other.

## Numbering

Pillars count up in two series and are written `PBSN0001` to `PBSN9999`, then
`PBSNA0001` to `PBSNZ9999`, then `PBSNAA0001`.

A plan number is written in the format from the settings. Clearance plot and
apartment plans share one counter; Regularization has its own. A ward uses its
LCDA's abbreviation, or its LGA's when the LCDA has none or there is no LCDA. A
number already held by a Surfboard plan is passed over. A plan keeps its number
through returns. Nothing is issued while the state's or the LGA's abbreviation, or
an officer's value, is missing.

A starting number cannot be moved back into numbers already issued.

The Clearance Number (prefix plus eight random characters) comes with the
Clearance application itself.

## Screens

Every page has the same header: the page name, a search box (`/` or Ctrl+K) for
pages, pillar numbers, plan numbers and, for the Super Admin, officers; a list of
what is left to set up (Super Admin); the notification bell; the light and dark
switch (in the account menu on a phone); and the account menu (name, roles,
areas, a password link, sign out).

The Register screen is open to every officer and only reads.

### The look of the shell

The sidebar and the top bar carry two looks that blend into each other without
stopping. **Option 1, "Survey contours":** a green rail with map contour lines and a
dark green top bar. **Option 2, "Forest depth rail with an Emerald header":** a
deeper rail lit from its top left corner and the brand-green top bar with a fine dot
grid. The background drifts from Option 1 to Option 2 and back to Option 1, one round
trip in 12 seconds, with a short rest at each end, for as long as the page is open.
It is the same in the light and the dark theme.

- It is drawn with two layers behind each bar; the second fades in and out over the
  first. Only opacity moves, so the text is never redrawn. The styles are in
  `ossg/web/shell-colours.css` and the layers in `ossg/web/components/ShellColourLayers.tsx`.
  The length of the round trip is the one line `--ossg-loop-length`.
- Someone whose system is set to reduce motion sees Option 1 and nothing moves.
- Under the name in the sidebar a gold caption names the state the Office works for
  (`LAGOS STATE`, from `OSSG_CONFIG.homeState`). It shows only while the sidebar is
  open wide.
- The entry for the page you are on is a soft white lift with a mint icon, not blue.
- Nothing about this is printed: the sidebar and top bar are left off paper.

## Notifications

Shown inside the platform only: no email, text or push. The bell counts what is
unread and lists the latest five; the Notifications page lists them all. Each
officer sees only their own, and can mark one or all as read. The page has a
search box (`?q=` in the address) that keeps the messages whose title or text
holds the words typed, in any letter case; the bell still counts every unread
one.

| When                                          | Who is told                             |
| :-------------------------------------------- | :-------------------------------------- |
| An officer is added with roles                | That officer                            |
| An officer is added                           | The other Super Admins                  |
| Roles, Super Admin or the direct route change | That officer                            |
| Areas are given or taken away                 | That officer                            |
| A setting is saved                            | The other Super Admins                  |
| A plan is sent to the ZSO                     | The area's ZSO                          |
| A plan is approved by the ZSO                 | The area's examiner                     |
| A plan is approved at examination             | The Surveyor General                    |
| A plan is returned                            | Whoever it goes back to                 |
| A plan is signed                              | Its Zonal, ZSO and Examination Officers |
| Nobody can take a plan at the next stage      | The Super Admins                        |

The person who adds an officer sees a short message on the page (a toast that
goes by itself after six seconds, in green when the email went and amber when it
did not) and is not sent a notification. A new officer who is a Super Admin is
told once, about their own access, and not again about being added.

Nobody is told about their own change. A message is written in the same
transaction as the change. An officer who is switched off is not told. The bell
looks again on each page, when the tab is reopened and once a minute. Messages
are not deleted.

## Lists, grids, search and pages

Every table of records (Regularization and Revocation plans, Direct Clearance,
Clearance applications, Officers, the Register's pillars and plan numbers,
Notifications, the Audit log) is built from the same pieces in
`web/components/collection/`, so they look and work alike.

- **List first.** A table opens as a list. The switch at the right of the bar
  changes it to a grid of cards, and the choice is **kept in this browser for that
  page and that table**: Regularization's plans can be a grid while Revocation's stay
  a list, and the Register's Pillars and Plan numbers each remember their own. Where
  it is kept: `localStorage`, key `ossg:view:<page>:<table>` (`viewMode.ts`). A
  browser that will not store it simply opens the list each time.
- **Search and filters.** A search box (it waits for a pause in typing), and
  where it helps one filter or more: Stage on plans, Status on Direct Clearance,
  Role and Status on Officers, Series on pillars, Record on the Audit log. What is
  switched on shows underneath as a chip with a button to take it off, and
  **Clear all**. The choices are kept in the address, so a filtered list can be
  bookmarked or sent.
- **Pages.** Under each table: "Showing 21 to 40 of 134", Previous, the page
  numbers (the first, the last and those beside the current page) and Next.
- **Where the work is done.** Plans, Clearances, applications and the Audit log are
  searched and filtered in the database, so a page and its total always agree. The
  officers' list is loaded whole (it is short) and filtered in the browser.
  A search only ever narrows what the officer may already see: on "Waiting for me" it
  cannot reach plans that are not theirs, and another officer's Clearance draft
  never appears. `%` and `_` in the search are ordinary characters.

| Route                 | Added parameters                                                            |
| :-------------------- | :-------------------------------------------------------------------------- |
| `cases`               | `q` (plan number, name on the plan, area), `stage`                          |
| `clearances`          | `q` (number, surveyor, company, SURCON number, a plan number), `status`     |
| `surfboard-clearance` | `q` (as for `clearances`), next to `view`                                   |
| `audit`               | `q` (action, record, officer's email), `entity`; the reply lists `entities` |
| `notifications`       | `q` (title or text)                                                         |

## Regularization

See [`regularization.md`](regularization.md). Screens: `/ossg/regularization`
(queue), `/new`, and one page per plan.

## Direct Clearance

See [`clearance.md`](clearance.md).

## Revocation

See [`revocation.md`](revocation.md).

## Audit log

Every change to officers, areas, settings and numbers is written in the same transaction
as the change: who, their roles, when, from which address, and the values before
and after. There is no way to edit or delete an entry in the app.

## API

All under `/api/v1/ossg`. Every route needs an officer session; changes need a
same-origin request. All except `me`, `waiting`, `register`, `notifications` and `cases`
need Super Admin; `cases` needs a Regularization role.

| Route                                                              | Methods                                        |
| :----------------------------------------------------------------- | :--------------------------------------------- |
| `me`                                                               | GET                                            |
| `waiting`                                                          | GET                                            |
| `officers`                                                         | GET, POST                                      |
| `officers/[officerId]`                                             | PATCH                                          |
| `officers/[officerId]/areas`                                       | PUT                                            |
| `officers/[officerId]/invite`                                      | POST                                           |
| `areas`                                                            | GET                                            |
| `areas/sync`                                                       | POST                                           |
| `areas/[areaId]`                                                   | PATCH                                          |
| `settings`                                                         | GET                                            |
| `settings/[key]`                                                   | PUT                                            |
| `settings/[key]/history`                                           | GET                                            |
| `settings/fees-csv`                                                | POST                                           |
| `audit`                                                            | GET                                            |
| `readiness`                                                        | GET                                            |
| `register`                                                         | GET                                            |
| `register/pillars`                                                 | GET                                            |
| `register/plan-numbers`                                            | GET                                            |
| `notifications` (`?q=` searches)                                   | GET                                            |
| `notifications/read`                                               | POST                                           |
| `cases`                                                            | GET, POST                                      |
| `cases/preview`                                                    | POST                                           |
| `cases/map`                                                        | GET                                            |
| `cases/[caseId]`                                                   | GET                                            |
| `cases/[caseId]/coordinates`                                       | PUT                                            |
| `cases/[caseId]/upload`                                            | POST                                           |
| `cases/[caseId]/documents`                                         | POST                                           |
| `cases/[caseId]/documents/[documentId]`                            | GET (`?view=1` opens a PDF in the browser)     |
| `cases/[caseId]/verify`                                            | POST                                           |
| `cases/[caseId]/submit`                                            | POST                                           |
| `cases/[caseId]/approve`                                           | POST                                           |
| `cases/[caseId]/return`                                            | POST                                           |
| `cases/[caseId]/sign`                                              | POST                                           |
| `cases/[caseId]/signed`                                            | GET                                            |
| `signatures`                                                       | GET, POST                                      |
| `signatures/[id]`                                                  | DELETE                                         |
| `clearances`                                                       | GET, POST                                      |
| `clearances/surveyor`                                              | POST                                           |
| `clearances/preview`                                               | POST                                           |
| `clearances/report` (Super Admin)                                  | GET                                            |
| `clearances/[clearanceId]`                                         | GET, PATCH, DELETE                             |
| `clearances/[clearanceId]/surcon`                                  | POST                                           |
| `clearances/[clearanceId]/plans`                                   | POST                                           |
| `clearances/[clearanceId]/plans/[planId]`                          | DELETE                                         |
| `clearances/[clearanceId]/upload`                                  | POST                                           |
| `clearances/[clearanceId]/files`                                   | POST                                           |
| `clearances/[clearanceId]/files/[fileId]`                          | GET                                            |
| `clearances/[clearanceId]/approve`                                 | POST                                           |
| `clearances/[clearanceId]/plans/[planId]/name`                     | PUT                                            |
| `clearances/[clearanceId]/plans/[planId]/amend`                    | POST (changes an approved plan)                |
| `clearances/[clearanceId]/plans/[planId]/amend/preview`            | POST (what the change would do; saves nothing) |
| `surfboard-clearance/[applicationId]/plans/[planId]/name`          | PUT                                            |
| `surfboard-clearance/[applicationId]/plans/[planId]/amend`         | POST                                           |
| `surfboard-clearance/[applicationId]/plans/[planId]/amend/preview` | POST                                           |
| `cases/[caseId]/name`                                              | PUT                                            |
| `revocations`                                                      | POST                                           |
| `revocations/preview`                                              | POST                                           |
| `revocations/[caseId]/table`                                       | PUT                                            |
| `revocations/[caseId]/plan-number`                                 | PUT                                            |
| `verify/[publicId]` (no sign-in)                                   | GET                                            |
| `result/[clearanceId]` (no sign-in)                                | GET                                            |
