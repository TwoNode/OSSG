"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import type { Me } from "@/ossg/domain/officers";
import { loginUrlFor } from "@/ossg/domain/returnPath";
import { OSSG_ROLE_LABELS } from "@/ossg/domain/roles";
import { Platform } from "@/ossg/host/platform";
import { useNativeAuthRefresh } from "@/ossg/host/web/auth";
import {
  ConfirmedLogoutLink,
  RAIL_WIDTH_CLASS,
  Sidebar,
  useSidebar,
  useStore,
  type MenuItem,
} from "@/ossg/host/web/shell";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useIsDesktop } from "@/ossg/web/useIsDesktop";
import { MeContext } from "@/ossg/web/session";
import { navPages } from "@/ossg/web/nav";
import { WaitingContext, useWaitingLoader } from "@/ossg/web/waiting";
import { signOut } from "@/ossg/web/signOut";
import { OssgHeader } from "@/ossg/web/components/header/OssgHeader";
import { ToastProvider } from "@/ossg/web/components/Toast";
import { SidebarBackdrop } from "@/ossg/web/components/SidebarBackdrop";
import { RailColourLayers } from "@/ossg/web/components/ShellColourLayers";

const { colors } = OSSG_CONFIG;
const SIDEBAR_WIDTH = " lg:w-[284px] ";
// Painted first, and covered by the colour loop; it is what shows if that cannot be drawn.
const RAIL = `linear-gradient(180deg, ${colors.dark} 0%, ${colors.deep} 100%)`;
// The sidebar's active entry is tinted from the product's brand colour, which on
// this shell would be Surfboard blue. A soft white lift, with a mint icon, suits
// both colours of the loop.
const ACTIVE_ENTRY = {
  "--color-brand-primary": "rgba(255, 255, 255, 0.5)",
  "--color-brand-primary-light": "#CDEFE0",
} as React.CSSProperties;
const CAPTION = `${OSSG_CONFIG.homeState} State`;

/**
 * The same dashboard frame as Surfboard's admin and MDA screens (sidebar, header,
 * theme switch), with the officer loaded from the API, which decides what they see.
 */
export function OssgShell({ children }: { children: React.ReactNode }) {
  const sidebar = useStore(useSidebar, (x) => x);
  const router = useRouter();
  // The shared sidebar keeps "collapsed to icons" on a phone too, where the
  // drawer has to show the names. So collapsing is offered on desktop only.
  const isDesktop = useIsDesktop();
  const [me, setMe] = useState<Me | null>(null);
  useNativeAuthRefresh(Platform.OSSG);
  const waiting = useWaitingLoader(me !== null);

  useEffect(() => {
    ossgFetch<Me>("/me")
      .then(setMe)
      // Signing in brings the officer back to the page they were opening.
      .catch(() => router.replace(loginUrlFor(window.location)));
  }, [router]);

  if (!sidebar || !me) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  const name = `${me.firstName} ${me.lastName}`.trim();
  const roleLabel = me.isSuperAdmin
    ? "Super Admin"
    : me.roles.map((r) => OSSG_ROLE_LABELS[r]).join(", ") || "Officer";

  const items: MenuItem[] = [
    ...navPages(me, waiting),
    {
      element: (
        <ConfirmedLogoutLink
          key="logout"
          onConfirm={signOut}
          trigger={
            <button
              type="button"
              aria-label="Logout"
              title="Logout"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-white/55 transition-colors duration-200 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          }
        />
      ),
    },
  ];

  return (
    <MeContext.Provider value={me}>
      <WaitingContext.Provider value={waiting}>
        <ToastProvider>
          <div className="flex h-screen max-h-screen w-screen max-w-screen overflow-hidden print:block print:h-auto print:max-h-none print:w-auto print:overflow-visible">
            {sidebar.isOpen && (
              <SidebarBackdrop onClose={() => sidebar.toggleOpen()} />
            )}
            <div
              className={
                (isDesktop && sidebar.isRailCollapsed
                  ? RAIL_WIDTH_CLASS
                  : SIDEBAR_WIDTH) +
                " relative h-full shrink-0 transition-[width] duration-300 ease-in-out print:hidden"
              }
              style={ACTIVE_ENTRY}
            >
              <Sidebar
                items={items}
                userName={name}
                userRole={roleLabel}
                sideBarWidthClass={SIDEBAR_WIDTH}
                title={OSSG_CONFIG.name}
                logoSrc={OSSG_CONFIG.logoPath}
                enableRailCollapse={isDesktop}
                railBackground={RAIL}
                railLayers={<RailColourLayers />}
                subtitle={CAPTION}
                subtitleColor={colors.gold}
                toggleColor={colors.green}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
              <OssgHeader
                roleLabel={roleLabel}
                onMenu={() => sidebar.toggleOpen()}
              />
              <div className="relative flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 print:overflow-visible print:p-0">
                <div className="mx-auto max-w-400">{children}</div>
              </div>
            </div>
          </div>
        </ToastProvider>
      </WaitingContext.Provider>
    </MeContext.Provider>
  );
}
