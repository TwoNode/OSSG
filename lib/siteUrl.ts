/**
 * The public origin of the deployment that is running this code, for links
 * that leave the app (password links, emails).
 *
 * Resolution order:
 *   1. BASE_URL: set it in every environment.
 *   2. On Vercel: a preview's branch address, else the project's production domain.
 *   3. This machine.
 *
 * Never another product's site: a password link carries a token. Deliberately
 * not derived from the request's Host header, because a forged Host would
 * poison those links.
 */
const clean = (value: string | undefined) => {
  const trimmed = value?.trim().replace(/\/+$/, "");
  return trimmed ? trimmed : undefined;
};

const withProtocol = (host: string) =>
  /^https?:\/\//i.test(host) ? host : `https://${host}`;

export function getSiteUrl(): string {
  const configured = clean(process.env.BASE_URL);
  if (configured) return configured;
  const host =
    process.env.VERCEL_ENV === "preview"
      ? (clean(process.env.VERCEL_BRANCH_URL) ?? clean(process.env.VERCEL_URL))
      : clean(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  return host ? withProtocol(host) : "http://localhost:3000";
}
