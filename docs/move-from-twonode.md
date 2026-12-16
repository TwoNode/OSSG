# Moving OSSG out of TwoNode

Decided 2026-12-15 by the maintainer: OSSG becomes its own Next.js project and
repository (`OSSG`, private, under the TwoNode organisation), with **its own
PostgreSQL + PostGIS database**, and talks to Surfboard over a signed API.

## What was done in this repository

- Copied `ossg/`, its pages and routes, the Prisma models and the look (Tailwind
  tokens, UI kit, dashboard shell) from TwoNode's `feat/ossg-surfboard-clearance`
  branch (phases 0 to 5; phases 0 to 4 are in TwoNode's `dev`). Same folder
  layout, same `@/ossg/...` imports, so nothing in the module was renamed.
- Rewrote only the shared layer (`ossg/host/` and what it reaches): sign-in
  (login, refresh, logout, password link; one platform, `ossg`), session and CSRF,
  rate limit, mail, the database client, the Record Copy engine (copied), the
  AI reader (a small `fetch`), the Lagos imagery shift (a constant).
- One baseline migration (`prisma/migrations/20261216090000_initial`) replaces
  TwoNode's nine `*_ossg_*` migrations. PostGIS is created by it.
- **Phase 5 was redesigned for two databases** (`ossg/docs/surfboard-link.md`): the
  one transaction that held Surfboard's plans and saved the application is now a
  hold, a save and a compensating release; approval writes the numbers back
  through an API call inside OSSG's transaction. The surveyor's screens moved to
  `handoff/surfboard-screens/` (they are Surfboard's), and the surveyor's routes
  became signed service routes, `app/api/v1/partner/surfboard/clearance/*`.
- 202 tests pass against a real PostGIS database (Surfboard replaced by
  `server/__tests__/fakeSurfboard.ts`), `tsc` is clean, `next build` passes.

## Not done: the TwoNode side (a separate pull request there)

1. **Partner API in Surfboard** (BUILT 2026-12-15 in the TwoNode repository, branch `feat/surfboard-ossg-partner`, `surfboard/clearanceLink/`; 23 tests against Postgres, including real routes signed as OSSG signs; merged into TwoNode `dev` 2026-12-16 as PR #659) (`/api/v1/partner/ossg/*`, contract in
   `ossg/docs/surfboard-link.md`): signature check, plan numbers, surveyors,
   receipts (`checkReceiptPair`), plan reads, file links, the hold table and its
   enforcement on every Surfboard write path (today `planLocks.ts` queries OSSG
   tables, which no longer exist there), `OPEN_CLEARANCE` from its own holds.
2. **Surfboard's surveyor pages** (BUILT 2026-12-15 in the TwoNode repository, branch `feat/surfboard-clearance-pages`, merged into TwoNode `dev` 2026-12-16 as PR #660: `/surfboard/dashboard/clearance/*` and six routes under `/api/v1/surfboard/clearance/*` that check the session, CSRF and subscription, then sign and forward to OSSG's partner routes). Run for real once, with both products on local Postgres databases: list, options (OSSG calling Surfboard's partner API back), preview refusals, a bad body, and Surfboard's call to `/link` all answered correctly. A full submit (receipts, the hold, approval) was **not** run for real: it needs the Office's settings and a real Remita receipt. The pages have no map or corner sketch yet.
3. **Remove OSSG from TwoNode**: `ossg/`, `app/(projects)/(ossg)`, `app/api/v1/ossg`,
   `prisma/schema/ossg.prisma` and its migrations (not yet on staging or
   production: PR #656 was never merged, so no data exists there), the host edits
   listed in the old `ossg/README.md` ("Host files that were changed for OSSG"),
   `Platform.OSSG`, `public/OSSG_Logo.png` (Surfboard's MDA screens use it; keep a copy).
4. **Link-back** (phase 6, built here; Surfboard's half BUILT 2026-12-15 on the same TwoNode branch): Surfboard calls OSSG's `/link` route when a surveyor adds or changes a plan or their SURCON number, and implements `POST /plans/{id}/link` (`ossg/docs/link-back.md`). Surfboard's Certificate of Deposit screens stay where they are; OSSG's landing card opens them from `NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL`.

## Not done: running it

- The repository exists (TwoNode/OSSG, private).
- No deployment: pick the host (Vercel project or other), set the variables in
  `.env.example`, point a domain at it, run `npx prisma migrate deploy`, then
  `npm run create-super-admin`.
- Load the boundary table into the new database from TwoNode's
  (`pg_dump -t nigeria_ward_admin_boundaries`), then each officer's areas in the
  Areas screen.
- `verification.baseUrl` (the QR code on signed plans) starts empty: set it in
  Settings to the new address. Nothing was signed in production yet.
- The Lagos imagery shift is a constant here (`ossg/host/geo.ts`); if Surfboard's
  admin changes theirs, change this one too, or give OSSG a setting.
