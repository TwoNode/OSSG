# OSSG: Office of the State Surveyor-General platform

The officers' platform of the Lagos State Office of the Surveyor-General. It was
built inside the TwoNode codebase and moved to this repository on 2026-12-15
(see [`../docs/move-from-twonode.md`](../docs/move-from-twonode.md)). It keeps
the module layout it had there: all of OSSG's own code is in this folder, and
only a short, listed set of files outside it is shared (the "host" files below:
sign-in, UI building blocks, mail, the database client).

- What it does: [`docs/platform.md`](docs/platform.md)
- Its functions: [`docs/functions.md`](docs/functions.md)
- Regularization: [`docs/regularization.md`](docs/regularization.md);
  Revocation: [`docs/revocation.md`](docs/revocation.md); direct
  Clearance: [`docs/clearance.md`](docs/clearance.md); Clearance through
  Surfboard: [`docs/surfboard-clearance.md`](docs/surfboard-clearance.md); who opens which page:
  [`docs/access.md`](docs/access.md)
- Talking to Surfboard (a separate product): [`docs/surfboard-link.md`](docs/surfboard-link.md)

## Layout

| Folder     | Holds                                                | May import                              |
| :--------- | :--------------------------------------------------- | :-------------------------------------- |
| `domain/`  | Rules and shapes: roles, fees, areas, numbering      | `domain/`, `zod`                        |
| `server/`  | Access check, services, API handlers, sign-in store  | `domain/`, `host/` (not `host/web/`)    |
| `web/`     | Screens, shell, components, the browser's API client | `domain/`, `host/web/`, `host/platform` |
| `host/`    | The only code that imports from the rest of the repo | anything                                |
| `scripts/` | Run by hand                                          | `domain/`, `server/`, `host/`           |

`app/(projects)/(ossg)/`, `app/api/v1/ossg/` and `app/api/v1/partner/` are
wiring only: each file is a one-line re-export from this folder, because
Next.js needs the files there.

`__tests__/boundary.test.ts` enforces all of this, and fails if a tie to the
shared files is added without being written down on this page.

## Where to put new code

- A rule with no database or screen in it: `domain/`, with a test.
- Something that reads or writes data: `server/services/`. Write the audit entry
  in the same transaction as the change (`auditService.writeAudit`).
- A new endpoint: a handler in `server/api/` wrapped in `withOssg`, and a
  one-line `route.ts` under `app/api/v1/ossg/`.
- A new screen: `web/screens/`, and a one-line `page.tsx` under
  `app/(projects)/(ossg)/ossg/`.
- Something needed from the rest of the repo: add it to a file in `host/` and
  to the table below. Do not import it directly.

New tables are named `Ossg*` and live in `prisma/schema/ossg.prisma`.

## Dependencies on the rest of the repo ("host")

### Imports, all through `host/`

| Adapter              | Shared module                                         | Used for                                                                     |
| :------------------- | :---------------------------------------------------- | :--------------------------------------------------------------------------- |
| `host/db.ts`         | `@/lib/prisma`                                        | Database client (adds pool limits)                                           |
|                      | `@/prisma/generated`                                  | Prisma types and errors                                                      |
| `host/authTables.ts` | `@/lib/prisma`                                        | Writes `PasswordResetToken`, `RefreshToken`                                  |
|                      | `@/utils/platform`                                    | The `ossg` platform id on those rows                                         |
| `host/boundaries.ts` | `@/lib/prisma`                                        | Reads `nigeria_ward_admin_boundaries`                                        |
| `host/http.ts`       | `@/lib/api/withAuth`                                  | Session check, JSON errors                                                   |
|                      | `@/lib/api/validate`                                  | Request body validation                                                      |
|                      | `@/lib/api/errors`                                    | Error classes and their status codes                                         |
|                      | `@/lib/auth/csrf`                                     | Same-origin check on changes                                                 |
|                      | `@/lib/auth/rateLimit`                                | Limits (stored in `LoginAttempt`)                                            |
| `host/pdfRender.ts`  | None (npm packages and `public/pdfjs/standard_fonts`) | Draws the page that is signed                                                |
| `host/pdfLayout.ts`  | None (npm package `pdfjs-dist`)                       | Where each piece of text stands on a drawing's first page                    |
| `host/geo.ts`        | `@/lib/geo/crs`                                       | Projected coordinates to longitude/latitude, and the Lagos shift for drawing |
| `host/recordCopy.ts` | `@/lib/recordCopy/pdfUtils`                           | Text of a PDF drawing                                                        |
|                      | `@/lib/recordCopy/verification`                       | Record copy verification engine (a copy of Surfboard's)                      |
| `host/planReader.ts` | None (OpenAI over `fetch`, `OPENAI_API_KEY`)          | AI reading of a plan number and of a pillar table                            |
| `host/platform.ts`   | `@/utils/platform`                                    | `Platform.OSSG`, `OssgSessionRole`                                           |
|                      | `@/lib/api/types`                                     | API response shape                                                           |
|                      | `@/lib/auth/userLookup`                               | `NativeAuthUser` type                                                        |
| `host/mail.ts`       | `@/lib/mail/sendMail`                                 | `sendMail` (Zoho SMTP or ZeptoMail)                                          |
|                      | `@/lib/siteUrl`                                       | Public address for links in emails                                           |
| `host/web/ui.ts`     | `@/components/ui/button`                              | Button                                                                       |
|                      | `@/components/ui/input`                               | Text field (setup page)                                                      |
|                      | `@/components/ui/label`                               | Field label (setup page)                                                     |
|                      | `@/components/ui/password-input`                      | Password field with show and hide (setup page)                               |
|                      | `@/components/ui/alert`                               | Error message (setup page)                                                   |
|                      | `@/components/ui/card`                                | Card                                                                         |
|                      | `@/components/ui/dialog`                              | Dialog                                                                       |
|                      | `@/components/ui/dropdown-menu`                       | Account, setup and notification menus                                        |
| `host/web/shell.ts`  | `@/components/sidebars/sidebar`                       | Sidebar (also takes `railLayers`, `subtitle`, `subtitleColor`)               |
|                      | `@/components/sidebars/menu`                          | Menu item type                                                               |
|                      | `@/hooks/use-sidebar`, `@/hooks/use-store`            | Sidebar open and collapsed state                                             |
|                      | `@/components/dashboard/ThemeToggle`                  | Light and dark switch                                                        |
|                      | `@/hooks/useTheme`                                    | Theme switch in the account menu on a phone                                  |
|                      | `@/components/ConfirmedLogoutLink`                    | Sign-out confirmation                                                        |
| `host/web/auth.ts`   | `@/components/auth/AuthSplitLayout`                   | Sign-in page frame                                                           |
|                      | `@/components/auth/NativeAuthCard`                    | Sign-in form                                                                 |
|                      | `@/components/auth/ResetPasswordCard`                 | Set and reset password form                                                  |
|                      | `@/hooks/useNativeAuthRefresh`                        | Keeps the 15-minute access token fresh                                       |
|                      | `@/lib/auth/clientRefreshManager`                     | Renews a session once on a 401                                               |
|                      | `@/lib/auth/authApiClient`                            | "Email me a password link" in the header                                     |

### Surfboard: not an import, a network call

`host/plans.ts`, `host/surveyors.ts`, `host/receipts.ts` and
`host/surfboardPlans.ts` all go through `host/surfboardClient.ts`, which calls
Surfboard's partner API with a signed request. Nothing else in OSSG knows
Surfboard exists. The contract and the order of calls are in
[`docs/surfboard-link.md`](docs/surfboard-link.md).

### Files outside `ossg/` that know about OSSG

| File                                                                                                                                                                | What it does                                                   |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------- |
| `app/page.tsx`                                                                                                                                                      | The public front page at `/` (`web/screens/LandingScreen.tsx`) |
| `utils/platform.ts`                                                                                                                                                 | `Platform.OSSG`, `OssgSessionRole`                             |
| `lib/auth/userLookup.ts`                                                                                                                                            | Finds an officer for sign-in (calls `server/accountStore.ts`)  |
| `lib/auth/passwordReset.ts`                                                                                                                                         | Issues the password link (path from `OSSG_CONFIG`)             |
| `lib/mail/passwordEmail.ts`                                                                                                                                         | The password email (OSSG name and colour)                      |
| `app/api/v1/auth/login/route.ts`                                                                                                                                    | Officers' sessions last one day                                |
| `app/api/v1/auth/logout/route.ts`, `app/api/v1/auth/refresh/route.ts`, `app/api/v1/auth/request-password-reset/route.ts`, `app/api/v1/auth/reset-password/route.ts` | The rest of the sign-in endpoints                              |

### Things used without an import

A search for imports will not find these.

- **Sign-in endpoints.** The forms and the shell call `/api/v1/auth/login`,
  `logout`, `refresh`, `request-password-reset` and `reset-password`, with
  `platform: "ossg"`. They are in this repo.
- **Cookies.** `access_token_ossg` and `refresh_token_ossg`.
- **Password tokens.** `host/authTables.ts` stores a SHA-256 hash, which
  `lib/auth/passwordReset.ts` and the reset route read back.
- **Password hashes** are bcrypt, in `OssgOfficer.passwordHash`.
- **Root layout** `app/layout.tsx` provides the styles (`app/globals.css`), the
  font, the theme provider.
- **Headers.** `next.config.mjs` sends `X-Robots-Tag: noindex` on every path.
- **File storage.** `host/storage.ts` talks to S3 with the SDK, using `AWS_REGION`,
  `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_BUCKET_NAME`. Keys start
  `ossg/` and are kept so in the database. `OSSG_S3_PREFIX` (for example
  `ossg-staging`) swaps that first part for another folder at the bucket, so two
  installations can share one bucket and one key; only `host/storage.ts` knows
  (`domain/storageKeys.ts` holds the rule). The browser uploads straight to the
  bucket, so its CORS rules must allow `PUT` from the site. `OSSG_S3_ENDPOINT` is
  only for a stand-in on a developer's machine.
- **Public address.** `/verify/{id}` is printed in the QR code of signed plans and
  must keep working. Its map loads tiles from Google and OpenStreetMap
  ([`docs/map-viewer.md`](docs/map-viewer.md)).
- **Environment variables:** see `.env.example`. `SETUP_TOKEN` opens the first-run
  setup page (`/ossg/setup`, `server/services/setupService.ts`); without it, or once a
  Super Admin exists, the page is closed.
- **Database extension.** The boundary table has a PostGIS geometry column.
- **Database locks.** Numbering and area loading use PostgreSQL advisory locks
  (`pg_advisory_xact_lock`).
- **Imagery shift.** `host/geo.ts` holds the Lagos shift for Google imagery as a
  constant (the value Surfboard starts with). Every map applies it when it draws
  (`web/components/map/PlanMap.tsx`); stored and printed values never move.
- **Outside services the browser calls.** Map tiles from `mt1.google.com` and
  `tile.openstreetmap.org`, and place search from `nominatim.openstreetmap.org`
  (nothing is sent but what the officer types). See `docs/map-viewer.md`.
- **Sidebar preference.** The sidebar remembers its state in the browser
  (`localStorage`, key `sidebar`). OSSG turns collapsing off below desktop width
  because the phone drawer would show icons only (`web/components/OssgShell.tsx`).
- **Tests** run with `vitest.config.mts` and its `@/` path alias; Surfboard is
  replaced by an in-memory stand-in (`server/__tests__/fakeSurfboard.ts`).

## Running it

```bash
# first Super Admin: the setup page (/ossg/setup, needs SETUP_TOKEN), or, for recovery,
# this command, which prints a set-password link
DATABASE_URL=... npx tsx ossg/scripts/create-super-admin.ts you@example.com First Last

# tests; the database tests need a throwaway PostGIS database on this machine
npx vitest run ossg
OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
```

The migration must be applied (`npx prisma migrate deploy`) before the code that
needs it is deployed.
