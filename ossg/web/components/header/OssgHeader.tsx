"use client";

import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { ThemeToggle } from "@/ossg/host/web/shell";
import { navPages } from "@/ossg/web/nav";
import { useMe } from "@/ossg/web/session";
import { HeaderColourLayers } from "@/ossg/web/components/ShellColourLayers";
import { GlobalSearch } from "./GlobalSearch";
import { NotificationBell } from "./NotificationBell";
import { SetupReminder } from "./SetupReminder";
import { UserMenu } from "./UserMenu";

export function OssgHeader({
  roleLabel,
  onMenu,
}: {
  roleLabel: string;
  onMenu: () => void;
}) {
  const me = useMe();
  const pathname = usePathname();
  // A page under another one (a single plan) carries its parent's name.
  const page = navPages(me).findLast(
    (p) =>
      pathname === p.url ||
      (p.url !== OSSG_CONFIG.homePath && pathname.startsWith(`${p.url}/`))
  );

  return (
    <header
      // `isolate` keeps the colour loop's layers behind the bar's own content.
      className="print:hidden relative isolate flex h-16 w-full shrink-0 items-center gap-1.5 px-2 shadow sm:gap-3 sm:px-6"
      // Painted first, and covered by the colour loop; it is what shows if that cannot be drawn.
      style={{ background: OSSG_CONFIG.colors.dark }}
    >
      <HeaderColourLayers />
      <button
        type="button"
        onClick={onMenu}
        className="-ml-1 rounded-lg p-2 hover:bg-white/10 lg:hidden"
        aria-label="Toggle sidebar"
      >
        <Menu className="h-6 w-6 text-white" />
      </button>
      <div className="min-w-0 flex-1 md:min-w-28">
        <p className="truncate text-sm font-semibold text-white">
          {page?.label ?? OSSG_CONFIG.name}
        </p>
        <p className="hidden truncate text-xs text-white/65 lg:block">
          {OSSG_CONFIG.officeName}
        </p>
      </div>
      <GlobalSearch />
      {me.isSuperAdmin && <SetupReminder />}
      <NotificationBell />
      {/* A phone has no room for it: the account menu offers it there. */}
      <ThemeToggle className="hidden sm:flex border-white/25 bg-white/10 text-white hover:bg-white/20 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20" />
      <UserMenu roleLabel={roleLabel} />
    </header>
  );
}
