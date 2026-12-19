/**
 * How a table is shown, and the memory of it. Every table opens as a list; the
 * last choice is kept in this browser for that page and that table, so Register's
 * "Pillars" can be a grid while its "Plan numbers" stay a list.
 */
export type ViewMode = "list" | "grid";

export const DEFAULT_VIEW: ViewMode = "list";

/** Where one table's choice is kept. */
export const viewKey = (page: string, table: string) =>
  `ossg:view:${page}:${table}`;

type Reader = Pick<Storage, "getItem">;
type Writer = Pick<Storage, "setItem">;

/** The remembered choice; the list for a table never seen or a value not understood. */
export function readView(store: Reader | undefined, key: string): ViewMode {
  try {
    return store?.getItem(key) === "grid" ? "grid" : DEFAULT_VIEW;
  } catch {
    // Storage can be switched off (private windows, blocked site data).
    return DEFAULT_VIEW;
  }
}

/** Keeps the choice. A browser that will not store it just forgets it next time. */
export function saveView(
  store: Writer | undefined,
  key: string,
  mode: ViewMode
): void {
  try {
    store?.setItem(key, mode);
  } catch {
    // Not remembering is better than an error on a button press.
  }
}
