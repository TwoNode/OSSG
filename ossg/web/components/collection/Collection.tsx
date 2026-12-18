"use client";

import type React from "react";
import { Card } from "@/ossg/host/web/ui";
import type { ViewMode } from "@/ossg/web/viewMode";

/**
 * The rows of a table, as a list (one row each, divided) or a grid of cards. The
 * screen says what a row and a card hold; this lays them out the same way on every
 * page and says "Loading…" or why there is nothing.
 */
export function Collection<T>({
  rows,
  view,
  keyOf,
  renderRow,
  renderCard,
  empty,
}: {
  /** Undefined while the first answer is on its way. */
  rows: T[] | undefined;
  view: ViewMode;
  keyOf: (row: T) => string;
  renderRow: (row: T) => React.ReactNode;
  /** A card's contents; the row's own contents are used when not given. */
  renderCard?: (row: T) => React.ReactNode;
  /** Said when there is nothing to show. */
  empty: string;
}) {
  if (!rows?.length) {
    return (
      <Card>
        <p className="p-4 text-sm text-muted-foreground">
          {rows ? empty : "Loading…"}
        </p>
      </Card>
    );
  }
  if (view === "grid") {
    return (
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <li key={keyOf(row)} className="min-w-0">
            <Card className="h-full overflow-hidden">
              {(renderCard ?? renderRow)(row)}
            </Card>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <Card>
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li key={keyOf(row)}>{renderRow(row)}</li>
        ))}
      </ul>
    </Card>
  );
}
