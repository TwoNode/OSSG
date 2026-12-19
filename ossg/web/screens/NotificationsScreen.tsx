"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import { errorText } from "@/ossg/web/apiClient";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
import {
  markNotificationsRead,
  useNotifications,
} from "@/ossg/web/notifications";
import { useDebouncedValue } from "@/ossg/web/useDebouncedValue";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { useViewMode } from "@/ossg/web/useViewMode";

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
  const asked = useDebouncedValue(q);
  const [view, setView] = useViewMode("notifications", "notifications");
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
      <CollectionToolbar
        search={{
          value: q,
          onChange: (value) => setParams({ q: value, page: null }),
          label: "Search notifications",
          placeholder: "Search notifications",
        }}
        view={view}
        onView={setView}
      />
      <Collection
        rows={data?.rows}
        view={view}
        keyOf={(item) => item.id}
        empty={
          asked.trim() ? "No notification matches that search." : "Nothing yet."
        }
        renderRow={(item) => (
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-3 py-3">
            <Dot read={!!item.readAt} />
            <div className="min-w-0 flex-1 basis-48">
              <Body item={item} />
            </div>
            <div className="ml-5 flex gap-2 sm:ml-0">
              <Actions item={item} mark={mark} />
            </div>
          </div>
        )}
        renderCard={(item) => (
          <div className="flex h-full flex-col gap-3 p-3">
            <div className="flex flex-1 items-start gap-3">
              <Dot read={!!item.readAt} />
              <div className="min-w-0 flex-1">
                <Body item={item} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Actions item={item} mark={mark} />
            </div>
          </div>
        )}
      />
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

type Item = NonNullable<
  ReturnType<typeof useNotifications>["data"]
>["rows"][number];

function Dot({ read }: { read: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${read ? "bg-transparent" : "bg-red-600"}`}
    />
  );
}

function Body({ item }: { item: Item }) {
  return (
    <>
      <p className={`text-sm ${item.readAt ? "" : "font-semibold"}`}>
        {item.title}
        {!item.readAt && <span className="sr-only"> (unread)</span>}
      </p>
      <p className="break-words text-sm text-muted-foreground">{item.body}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {new Date(item.createdAt).toLocaleString()}
      </p>
    </>
  );
}

function Actions({
  item,
  mark,
}: {
  item: Item;
  mark: (target: { id: string }) => void;
}) {
  return (
    <>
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
        <Button size="sm" variant="ghost" onClick={() => mark({ id: item.id })}>
          Mark as read
        </Button>
      )}
    </>
  );
}
