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

## The TwoNode side (done)

1. **Partner API in Surfboard** (`surfboard/clearanceLink/`, `/api/v1/partner/ossg/*`,
   contract in `ossg/docs/surfboard-link.md`): TwoNode PR #659.
2. **Surfboard's surveyor pages** (`/surfboard/dashboard/clearance/*`): TwoNode PR #660.
   They have no map or corner sketch yet.
3. **OSSG removed from TwoNode**: TwoNode PR #662, 2026-12-16.
4. **Link-back** (`ossg/docs/link-back.md`): built on both sides. Surfboard's
   Certificate of Deposit screens stay where they are; OSSG's landing card opens them
   from `NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL`.

Both products were run together on one machine on 2026-12-16, every service from
application to signature, with made-up data.

## Not done: running it

Nothing is deployed. The steps are in [`deploy.md`](deploy.md).
