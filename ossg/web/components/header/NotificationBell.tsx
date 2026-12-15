"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ossg/host/web/ui";
import type { NotificationView } from "@/ossg/domain/notifications";
import {
  markNotificationsRead,
  useNotifications,
} from "@/ossg/web/notifications";

const SHOWN = 5;

export function NotificationBell() {
  const router = useRouter();
  const { data, error } = useNotifications();
  const unread = data?.unread ?? 0;

  function open(item: NotificationView) {
    // A failed mark leaves it unread, which the next look shows.
    if (!item.readAt)
      void markNotificationsRead({ id: item.id }).catch(() => {});
    if (item.link) router.push(item.link);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={
          unread ? `Notifications: ${unread} unread` : "Notifications"
        }
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[calc(100vw-1rem)]"
      >
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        {!data?.rows.length ? (
          <DropdownMenuLabel className="text-sm font-normal text-muted-foreground">
            {error || (data ? "Nothing yet." : "Loading…")}
          </DropdownMenuLabel>
        ) : (
          data.rows.slice(0, SHOWN).map((item) => (
            <DropdownMenuItem
              key={item.id}
              onSelect={() => open(item)}
              className="items-start gap-2"
            >
              <span
                aria-hidden
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-red-600"}`}
              />
              <span className="min-w-0">
                <span
                  className={`block text-sm ${item.readAt ? "" : "font-semibold"}`}
                >
                  {item.title}
                  {!item.readAt && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">
                  {item.body}
                </span>
              </span>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        {unread > 0 && (
          <DropdownMenuItem
            onSelect={(event) => {
              // Stay open, so the dots are seen to clear.
              event.preventDefault();
              void markNotificationsRead({ all: true }).catch(() => {});
            }}
          >
            Mark all as read
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/ossg/notifications">See all notifications</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
