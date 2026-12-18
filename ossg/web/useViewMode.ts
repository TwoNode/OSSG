"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_VIEW,
  readView,
  saveView,
  viewKey,
  type ViewMode,
} from "@/ossg/web/viewMode";

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

/**
 * A table's view: the list until the officer picks the grid, and from then on
 * whatever they picked last, for this page and this table only. It reads the
 * memory after the first paint, so the page the server sends is always the list.
 */
export function useViewMode(page: string, table: string) {
  const key = viewKey(page, table);
  const [mode, setMode] = useState<ViewMode>(DEFAULT_VIEW);

  useEffect(() => {
    setMode(readView(storage(), key));
  }, [key]);

  const change = useCallback(
    (next: ViewMode) => {
      setMode(next);
      saveView(storage(), key, next);
    },
    [key]
  );
  return [mode, change] as const;
}
