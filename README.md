# OSSG

The Office of the State Surveyor-General's operations platform (Lagos): officers'
registers, Regularization, Revocation, Clearance (direct and through Surfboard),
signed plans with a public verification page.

Start with [`ossg/README.md`](ossg/README.md) (layout, ties to the rest of the repo),
[`ossg/docs/platform.md`](ossg/docs/platform.md) (what it does),
[`docs/deploy.md`](docs/deploy.md) (putting it live) and
[`docs/move-from-twonode.md`](docs/move-from-twonode.md) (how it got here).

```bash
pnpm install
cp .env.example .env.local        # fill it in; a PostGIS database is needed
npx prisma migrate deploy
pnpm dev                          # http://localhost:3000 -> /ossg
pnpm test                         # unit tests; add OSSG_TEST_DATABASE_URL for the database ones
```

Node 24, Next.js 16, Prisma 6, PostgreSQL with PostGIS.

## Branches

`dev` → `main` → `prod`, each step a pull request. Work branches off `dev` and goes
back into it; do not commit to `main` or `prod` directly.
