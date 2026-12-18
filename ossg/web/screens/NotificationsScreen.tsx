"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import { errorText } from "@/ossg/web/apiClient";
import {
  fieldClass,
  Notice,
  PageHeading,
  Pager,
} from "@/ossg/web/components/ui";
import {
  markNotificationsRead,
  useNotifications,
} from "@/ossg/web/notifications";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";

export default function NotificationsScreen() {
  return (
    <Suspense>
      <Notifications />
    </Suspense>
  );
}

function Notifications() {
  const [params, setParams] = useUrlSearch();
  const q = params.get("q") ?? "";
  const page = Number(params.get("page")) || 1;
  // Ask for the search once typing pauses, not on every key.
  const [asked, setAsked] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(q), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const { data, error } = useNotifications(page, asked);
  const [failed, setFailed] = useState("");

  function mark(target: { id: string } | { all: true }) {
    setFailed("");
    markNotificationsRead(target).catch((e) => setFailed(errorText(e)));
  }

  return (
    <div>
      <PageHeading
        title="Notifications"
        description="Changes that concern you, newest first."
        action={
          !!data?.unread && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => mark({ all: true })}
            >
              Mark all as read
            </Button>
          )
        }
      />
      {(error || failed) && <Notice>{failed || error}</Notice>}
      <input
        className={`${fieldClass} mb-3 w-full sm:max-w-xs`}
        type="search"
        aria-label="Search notifications"
        placeholder="Search notifications"
        value={q}
        onChange={(e) => setParams({ q: e.target.value, page: null })}
      />
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {!data
              ? "Loading…"
              : asked.trim()
                ? "No notification matches that search."
                : "Nothing yet."}
          </p>
        ) : (
          <ul>
            {data.rows.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-border px-3 py-3 last:border-0"
              >
                <span
                  aria-hidden
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-red-600"}`}
                />
                <div className="min-w-0 flex-1 basis-48">
                  <p
                    className={`text-sm ${item.readAt ? "" : "font-semibold"}`}
                  >
                    {item.title}
                    {!item.readAt && <span className="sr-only"> (unread)</span>}
                  </p>
                  <p className="break-words text-sm text-muted-foreground">
                    {item.body}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="ml-5 flex gap-2 sm:ml-0">
                  {item.link && (
                    <Button size="sm" variant="outline" asChild>
                      <Link
                        href={item.link}
                        onClick={() => !item.readAt && mark({ id: item.id })}
                      >
                        Open
                      </Link>
                    </Button>
                  )}
                  {!item.readAt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => mark({ id: item.id })}
                    >
                      Mark as read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {data && (
        <Pager
          page={page}
          total={data.total}
          pageSize={data.pageSize}
          onPage={(next) => setParams({ page: next > 1 ? String(next) : null })}
        />
      )}
    </div>
  );
}
