"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import { errorText } from "@/ossg/web/apiClient";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";
import {
  markNotificationsRead,
  useNotifications,
} from "@/ossg/web/notifications";

export default function NotificationsScreen() {
  const [page, setPage] = useState(1);
  const { data, error } = useNotifications(page);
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
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "Nothing yet." : "Loading…"}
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
          onPage={setPage}
        />
      )}
    </div>
  );
}
