/**
 * The place to go after signing in, taken from the address. Only a plain path on
 * this same site is followed: it must start with one "/", and a browser reads
 * "/\host" like "//host", so a backslash after the first slash is refused too, as
 * is any control character. Anything else gives null (the usual start page).
 */
export function safeReturnTo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(raw) ? raw : null;
}
