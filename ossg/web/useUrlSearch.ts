"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * A list's filters, kept in the address, so a search result can open a list
 * already filtered. A component using this needs a Suspense boundary above it.
 */
export function useUrlSearch() {
  const params = useSearchParams();
  const set = useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    const query = next.toString();
    window.history.replaceState(
      null,
      "",
      query ? `?${query}` : window.location.pathname
    );
  }, []);
  return [params, set] as const;
}
