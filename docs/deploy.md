# Putting OSSG live

Do staging first, then production, with **separate** databases and secrets for
each. Files may share one bucket and one set of AWS credentials, with a folder
for each (see [3. Storage](#3-storage)). Pair OSSG staging with Surfboard
staging, and OSSG production with Surfboard production.

The steps below were walked end to end on one machine on 2026-12-16 (both
products, made-up data, stand-ins for mail, storage, receipts and Google
imagery). What a local run cannot prove is listed under
[Before real applications](#before-real-applications).

## 1. What you need

- Node 24, pnpm.
- PostgreSQL with the **PostGIS** extension (the migration creates it, so the
  database user must be allowed to).
- A private S3 bucket. Staging and production may share one, each in its own folder.
- A mailbox (Zoho) or a ZeptoMail token.
- An HTTPS address for OSSG.
- A host that runs Next.js. On Vercel, the Hobby plan will not deploy a private
  organisation repository: it needs a paid plan or a short public window.

## 2. Variables

Every name is in [`.env.example`](../.env.example).

| Variable                                                                      | Note                                                                                                               |
| :---------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                | Use a pooled connection if the host is serverless.                                                                 |
| `JWT_SECRET`                                                                  | Long and random.                                                                                                   |
| `SETUP_TOKEN`                                                                 | At least 32 random characters. Opens `/ossg/setup`, for the first Super Admin only (step 4).                       |
| `BASE_URL`                                                                    | OSSG's own address, no trailing slash. Officers' password links are built from it.                                 |
| `EMAIL_USER`, `EMAIL_PASS`                                                    | Or `ZEPTOMAIL_TOKEN` with `ZEPTOMAIL_FROM`.                                                                        |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BUCKET_NAME` | A key limited to reading, writing and deleting in the OSSG folders of that bucket (section 3).                     |
| `OSSG_S3_PREFIX`                                                              | The folder this installation's files go in. Unset: `ossg`. Staging on a shared bucket: `ossg-staging` (section 3). |
| `SURFBOARD_API_URL`                                                           | Surfboard's public address. OSSG calls its API there, and emails to surveyors link to its pages.                   |
| `SURFBOARD_LINK_SECRET`                                                       | Signs OSSG's calls to Surfboard. Same value on both sides.                                                         |
| `SURFBOARD_PROTECTION_BYPASS`                                                 | Staging only. Leave empty for a live Surfboard (see the note after this table).                                    |
| `OSSG_PARTNER_SECRET`                                                         | Signs Surfboard's calls to OSSG. Same value on both sides, different from the one above.                           |
| `NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL`                                      | `<Surfboard address>/surfboard-mda/dashboard`. Read at build time.                                                 |
| `OSSG_ROOT_DOMAIN`                                                            | Production only: `surveyorgeneral.org`. Turns the front door on. Unset on staging.                                 |
| `OSSG_ONBOARDED_STATES`                                                       | Production only: states taken on, comma separated (`lagos`). Lagos if unset.                                       |
| `OPENAI_API_KEY`                                                              | Optional. Without it Revocation officers type the values themselves.                                               |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`, `TURNSTILE_HOSTNAMES`   | Optional bot check on sign-in.                                                                                     |

Do not set `OSSG_S3_ENDPOINT` (developer machines only).

**Addresses.** Lagos production is `https://lagos.surveyorgeneral.org`; staging is
`https://staging.surveyorgeneral.org`. On the production side `www.surveyorgeneral.org`
shows only the landing page and `surveyorgeneral.org` forwards to it; `BASE_URL`, the
uploads' CORS rule and the QR code address use the Lagos address (ossg/docs/platform.md,
Addresses).

**One Vercel project.** Both run in one project, `twonode-ossg`, connected to this
repository. Its production branch is `prod`. It keeps two sets of variables apart:

- **Staging** is a Preview deployment. Its variables are Preview variables limited to
  the branch `main`, and `staging.surveyorgeneral.org` is assigned to the branch `main`,
  so every push to `main` updates it.
- **Production** is the Production deployment. Its variables are the Production
  variables (including `OSSG_ROOT_DOMAIN` and `OSSG_ONBOARDED_STATES`), and a push to
  `prod` builds it. Staging variables never reach it and production ones never reach
  a Preview.
- **Vercel's own sign-in wall is off for this project.** Vercel treats an address tied
  to a branch as a preview and, with the wall on, sends every visitor to its sign-in
  page (the staging address did exactly that for a few minutes on 2026-12-17).
- **Build rule** (Settings, Git, Ignored Build Step): only the branches that should
  build do. Until Lagos goes live it is `[ "$VERCEL_GIT_COMMIT_REF" != "main" ]`, so
  only `main` builds. At go-live add `prod`:
  `[ "$VERCEL_GIT_COMMIT_REF" != "main" ] && [ "$VERCEL_GIT_COMMIT_REF" != "prod" ]`.
- **Before Lagos goes live**, `lagos.`, `www.` and the bare `surveyorgeneral.org` (a
  307 redirect to `www`) are on the project too, with `lagos.` and `www.` assigned
  to the branch `main`. They show the staging app with staging data, so a plan signed
  on staging can be checked at its printed address. This is a stand-in, not Lagos.
- **Going live** (needs the production AWS key and `SETUP_TOKEN` set as Production
  variables first): widen the build rule, take the branch off `lagos.` and `www.`
  (Settings, Domains, Git Branch: none), then build `prod`: redeploy its latest
  commit once the rule allows it.
- **Never** use "Promote to Production" on a build from `main`, and never run
  `vercel deploy --prod` from `main`: either would put a staging build, with staging
  data, behind the production addresses. Production is the `prod` branch only.

**A staging Surfboard behind Vercel's sign-in wall.** Vercel answers any request without
a Vercel login with a redirect to its sign-in page, so OSSG's calls never reach
Surfboard ("The surveyors' portal is not answering"). Turn on "Protection Bypass for
Automation" in that Vercel project's settings and put its secret in
`SURFBOARD_PROTECTION_BYPASS`; OSSG then sends it as `x-vercel-protection-bypass` with
every call (`host/surfboardClient.ts`). Keep the secret out of the repository and out of
chat, like the others. A live Surfboard has no wall, so leave the variable empty there.

## 3. Storage

**Private.** Keep the bucket private (Block Public Access on). Nobody reads a
file from the bucket directly: OSSG hands a signed link that works for five
minutes, and only to a signed-in officer with the right to see that file.

**One bucket, one set of credentials, a folder for each installation.** The
database keeps every file's key as `ossg/...`. `OSSG_S3_PREFIX` only changes
where that key sits in the bucket (`ossg/cases/x` is stored as
`ossg-staging/cases/x`); nothing in the database changes, and a value that is
not a plain folder name is refused.

| Installation | `OSSG_S3_PREFIX` | Folder in the bucket |
| :----------- | :--------------- | :------------------- |
| Production   | not set          | `ossg/`              |
| Staging      | `ossg-staging`   | `ossg-staging/`      |

- The one AWS key needs read, write and delete on **both** folders:
  `arn:aws:s3:::<bucket>/ossg/*` and `arn:aws:s3:::<bucket>/ossg-staging/*`.
- Set `OSSG_S3_PREFIX` before the first file is written. Files kept earlier under
  `ossg/` are not found afterwards. Copy them over (for staging test data:
  `aws s3 cp --recursive s3://<bucket>/ossg/ s3://<bucket>/ossg-staging/`, then
  remove the old `ossg/` folder before production starts), or discard them.
- Do not give two installations the same folder: their files would mix.

Files go straight from the browser to S3, so the bucket needs this CORS rule,
listing **every** OSSG address that uploads (with OSSG's real addresses):

```json
[
  {
    "AllowedOrigins": [
      "https://lagos.surveyorgeneral.org",
      "https://staging.surveyorgeneral.org"
    ],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3000
  }
]
```

## 4. Database and first build

```bash
pnpm install
DATABASE_URL=... npx prisma migrate deploy
pnpm build
```

Run `migrate deploy` **before** deploying any code that needs a new migration.

Copy the ward boundaries from Surfboard's database (the table is the same):

```bash
pg_dump --data-only --table=public.nigeria_ward_admin_boundaries "$SURFBOARD_DB_URL" \
  | psql "$OSSG_DB_URL"
```

Create the first Super Admin on the setup page. Set `SETUP_TOKEN` (at least 32
random characters, for example `openssl rand -hex 32`), deploy, then open
`/ossg/setup` and enter the token, the first and last name, an email and a
password. The account can sign in at once. The page works only while there is no
active Super Admin; after that it says setup is closed, and `SETUP_TOKEN` can be
removed.

If the page cannot be used, or the only Super Admin is locked out, run this
instead. It prints a password link, good for 72 hours:

```bash
DATABASE_URL=... BASE_URL=https://ossg.example.com \
  npx tsx ossg/scripts/create-super-admin.ts you@example.com First Last
```

## 5. Set up the Office (Super Admin, in this order)

1. **Areas**: load the state, then give the state and every LGA an abbreviation. An
   LCDA may have its own; without one its plan numbers print the LGA's.
2. **Officers**: add each officer and role, then assign areas. Switch on the direct
   Clearance route only for those who should have it.
3. **Signatures**: upload the Surveyor General's signature.
4. **Settings**:
   - Fees: **the figures that ship are samples.** Enter the real ones.
   - Clearance revenue code.
   - Pillar and plan numbering: set the **starting points** before the first number
     is given. Numbers are never reused.
   - Public verification address: `https://<OSSG address>/verify/`, then press
     Confirm. It is printed in the QR code of every signed plan and cannot be
     changed on a plan once signed, so use an address that will last.
   - QR code and signature position: one fixed place on the page for every plan.
     Try it on a real survey sheet, because the code covers whatever is there. The
     name, designation, state and date are written under the signature box, so
     leave room for four lines below it.

The Settings screen lists what is still missing. It does not check the fees or the
numbering starting points.

## 6. Turn on the link in Surfboard

Deploy OSSG first. Then deploy Surfboard with:

| Variable                | Value                             |
| :---------------------- | :-------------------------------- |
| `OSSG_API_URL`          | OSSG's address, no trailing slash |
| `SURFBOARD_LINK_SECRET` | the same value as in OSSG         |
| `OSSG_PARTNER_SECRET`   | the same value as in OSSG         |

Surfboard needs its migration `20261216130000_surfboard_ossg_link` (already applied
to its staging and production databases on 2026-12-16). Until the three variables
are set, Surfboard's Clearance pages do not exist and its plans behave as before.

## 7. Check it (on staging)

1. Sign in as Super Admin; Settings shows nothing missing.
2. As a test surveyor in Surfboard: apply for Clearance, paying a real fee (Surfboard reads
   the receipts from LASG and Remita, so made-up links are refused).
3. As the Charting Officer, send a query; answer it in Surfboard. Open the link in
   the email: it must open Surfboard, not OSSG.
4. Approve as both officers. In Surfboard the plan carries the new number.
5. Sign one Regularization plan, download it and scan the QR code with a phone.
6. Upload a file of a few MB (this proves the CORS rule).

## Before real applications

- **A real LASG receipt.** The revenue code is found in it by a text match that has
  only been tried on made-up receipts.
- **A real survey sheet.** Both the drawing check and the QR position were tried only
  on a text page made for the rehearsal.
- **Google imagery** on the result sheet and on every map is shifted by a constant
  for Lagos (`ossg/host/geo.ts`); check one known parcel on Google Hybrid, on a map
  and on the sheet.

## Looking after it

- `npx tsx ossg/scripts/reconcile-holds.ts` lists plans Surfboard still holds for an
  application OSSG does not have; add `--apply` to release them. It reads
  `DATABASE_URL`, `SURFBOARD_API_URL` and `SURFBOARD_LINK_SECRET`.
- Surfboard waits 4 seconds for OSSG when a surveyor saves a plan that may match a
  direct Clearance. If OSSG is slower (a cold start), the plan is still linked but
  the surveyor sees no message.
- The verification address must keep working for as long as signed plans exist.
