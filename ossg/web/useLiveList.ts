"use client";

/**
 * A list that keeps itself current. It loads when it opens or `key` changes, and
 * again every 15 seconds while the tab is showing, when the tab comes back, and
 * when the connection returns, so a plan another officer sends on appears or
 * leaves without a reload. A reload that finds nothing new changes nothing on
 * screen, and a failed one leaves the last list as it was and says so.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@/ossg/web/apiClient";

export const LIVE_MS = 15_000;

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export function useLiveList<T>(
  load: () => Promise<T>,
  key: string,
  everyMs = LIVE_MS
) {
  const [data, setData] = useState<{ key: string; value: T }>();
  const [error, setError] = useState("");
  const loader = useRef(load);
  const latest = useRef(0);

  useEffect(() => {
    loader.current = load;
  });

  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const value = await loader.current();
      if (mine !== latest.current) return;
      setError("");
      setData((old) =>
        old && old.key === key && same(old.value, value) ? old : { key, value }
      );
    } catch (e) {
      if (mine === latest.current) setError(errorText(e));
    }
  }, [key]);

  useEffect(() => {
    void refresh();
    const tick = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(tick, everyMs);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      // A reply still on its way for the old key is not wanted.
      latest.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [refresh, everyMs]);

  return {
    value: data?.key === key ? data.value : undefined,
    error,
    refresh,
  };
}
