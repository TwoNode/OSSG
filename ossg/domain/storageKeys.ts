/**
 * Where a file lives in the bucket. Pure.
 *
 * The database keeps every file's key as OSSG made it, starting `ossg/`. Where
 * two OSSG installations share one bucket (production and staging), each is given
 * its own folder with `OSSG_S3_PREFIX`, and only the place in the bucket changes:
 * `ossg/cases/…` is stored as `ossg-staging/cases/…`. Nothing in the database moves.
 */

/** The folder every OSSG key starts with. */
export const KEY_ROOT = "ossg";

/** A folder name: letters, digits, dot, dash and underscore, one or more levels. */
const FOLDER = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;

/**
 * The folder named by `OSSG_S3_PREFIX`, without slashes round it, or null when
 * none is set. A value that is not a plain folder name is refused rather than
 * guessed at, so no file is ever written somewhere unintended.
 */
export function folderFrom(value: string | undefined): string | null {
  const folder = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!folder) return null;
  if (
    !FOLDER.test(folder) ||
    folder.split("/").some((part) => /^\.+$/.test(part))
  ) {
    throw new Error(
      "OSSG_S3_PREFIX must be a plain folder name such as ossg-staging."
    );
  }
  return folder;
}

/**
 * The key to use in the bucket for an OSSG key. With no folder set the key is
 * used as it is. With one set, the key must be OSSG's own (under `ossg/`) and
 * its first part is swapped for the folder.
 */
export function bucketKey(key: string, folder: string | null): string {
  if (!folder || folder === KEY_ROOT) return key;
  if (!key.startsWith(`${KEY_ROOT}/`)) {
    throw new Error("A file key must start with ossg/.");
  }
  return `${folder}/${key.slice(KEY_ROOT.length + 1)}`;
}
