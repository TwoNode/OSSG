/**
 * The page numbers a pager shows: all of them when there are few, otherwise the
 * first, the last and the ones beside the current page, with "gap" where numbers
 * are left out.
 */
export function pageWindow(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const wanted = new Set(
    [1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages)
  );
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

/** "Showing 21 to 40 of 134", or nothing when there is nothing to show. */
export function showingText(page: number, pageSize: number, total: number) {
  if (total <= 0) return "";
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return from > total
    ? `${total.toLocaleString()} in all`
    : `Showing ${from.toLocaleString()} to ${to.toLocaleString()} of ${total.toLocaleString()}`;
}
