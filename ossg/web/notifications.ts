"use client";

/**
 * The officer's notifications, shared by the bell and the Notifications page.
 * Read again on each page, when the tab comes back, once a minute while it is
 * open, and at once when something is marked read.
 */
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { NotificationPage } from "@/ossg/domain/notifications";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";

const CHANGED = "ossg:notifications-changed";
const EVERY_MS = 60_000;

/** `search` keeps the messages that hold that text; the bell passes none. */
export function useNotifications(page = 1, search = "") {
  const pathname = usePathname();
  const [data, setData] = useState<NotificationPage>();
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(() => {
    // An answer that arrives after a newer request is dropped.
    const request = ++latest.current;
    const query = new URLSearchParams({ page: String(page) });
    if (search.trim()) query.set("q", search.trim());
    ossgFetch<NotificationPage>(`/notifications?${query}`)
      .then((next) => {
        if (request !== latest.current) return;
        setData(next);
        setError("");
      })
      .catch((e) => {
        if (request === latest.current) setError(errorText(e));
      });
  }, [page, search]);

  useEffect(() => {
    load();
    const whenVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = window.setInterval(whenVisible, EVERY_MS);
    window.addEventListener(CHANGED, load);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHANGED, load);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [load, pathname]);

  return { data, error };
}

export async function markNotificationsRead(
  target: { id: string } | { all: true }
) {
  await ossgFetch("/notifications/read", { method: "POST", body: target });
  window.dispatchEvent(new Event(CHANGED));
}
