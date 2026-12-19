"use client";

/**
 * The counts of what waits for the officer, loaded by the shell and read by the
 * sidebar and the Services cards. Fetched again on every page change, when the
 * tab comes back, and each minute; a failed call leaves the last counts as they were.
 */
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { WaitingCounts } from "@/ossg/domain/waiting";
import { ossgFetch } from "@/ossg/web/apiClient";

const REFRESH_MS = 60_000;

export const WaitingContext = createContext<WaitingCounts | null>(null);

const CHANGED = "ossg-waiting-changed";

/** Tells the shell that what waits for the officer may have changed, so the counts load again now. */
export const waitingMayHaveChanged = () =>
  window.dispatchEvent(new Event(CHANGED));

/** The counts, or null until they have loaded. */
export const useWaiting = () => useContext(WaitingContext);

/** For the shell: loads and keeps the counts fresh while `enabled`. */
export function useWaitingLoader(enabled: boolean): WaitingCounts | null {
  const pathname = usePathname();
  const [counts, setCounts] = useState<WaitingCounts | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      ossgFetch<WaitingCounts>("/waiting")
        .then((next) => alive && setCounts(next))
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    window.addEventListener(CHANGED, load);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener(CHANGED, load);
    };
  }, [enabled, pathname]);

  return counts;
}
