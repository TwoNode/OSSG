/** The pages an officer can reach. The sidebar, the header and the search read this one list. */
import {
  Bell,
  FileCheck2,
  BookMarked,
  LayoutGrid,
  Map as MapIcon,
  MapPinned,
  PenLine,
  ReceiptText,
  Ruler,
  ScrollText,
  Landmark,
  Settings,
  Undo2,
  Users,
} from "lucide-react";
import { mayOpen } from "@/ossg/domain/cases";
import { mayClearDirectly } from "@/ossg/domain/clearance";
import {
  mayReviewApplications,
  maySeeClearanceMap,
} from "@/ossg/domain/surfboardClearance";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import type { OssgRoleName } from "@/ossg/domain/roles";
import { badgeText, type WaitingCounts } from "@/ossg/domain/waiting";

export function navPages(
  me: {
    isSuperAdmin: boolean;
    directRoute: boolean;
    roles: OssgRoleName[];
  },
  /** When given, the entries that have plans waiting carry a count. */
  waiting?: WaitingCounts | null
) {
  const clearance = [
    ...(mayClearDirectly(me)
      ? [{ icon: Ruler, label: "Direct Clearance", url: "/ossg/clearance" }]
      : []),
    ...(mayReviewApplications(me)
      ? [
          {
            icon: FileCheck2,
            label: "Clearance applications",
            url: "/ossg/clearance-applications",
          },
        ]
      : []),
    // The Surveyor General sees the map without the queue.
    ...(maySeeClearanceMap(me)
      ? [
          {
            icon: MapIcon,
            label: "Clearance map",
            url: "/ossg/clearance-applications/map",
          },
        ]
      : []),
  ];
  const regularization = mayOpen(me.roles, "REGULARIZATION")
    ? [
        {
          icon: Landmark,
          label: "Regularization",
          url: "/ossg/regularization",
        },
        {
          icon: MapIcon,
          label: "Map viewer",
          url: "/ossg/regularization/map",
        },
      ]
    : [];
  const revocation = mayOpen(me.roles, "REVOCATION")
    ? [
        { icon: Undo2, label: "Revocation", url: "/ossg/revocation" },
        {
          icon: MapPinned,
          label: "Revocation map",
          url: "/ossg/revocation/map",
        },
      ]
    : [];
  const waitingAt = (url: string) =>
    url === "/ossg/regularization"
      ? waiting?.regularization
      : url === "/ossg/revocation"
        ? waiting?.revocation
        : url === "/ossg/clearance-applications"
          ? waiting?.clearanceApplications
          : undefined;
  const everyone = [
    { icon: LayoutGrid, label: "Services", url: OSSG_CONFIG.homePath },
    ...clearance,
    ...regularization,
    ...revocation,
    { icon: BookMarked, label: "Register", url: "/ossg/register" },
    { icon: Bell, label: "Notifications", url: "/ossg/notifications" },
  ].map((page) => ({
    ...page,
    section: undefined as string | undefined,
    badge: badgeText(waitingAt(page.url)),
    badgeAttention: true,
  }));

  const administration = [
    { icon: Users, label: "Officers", url: "/ossg/admin/officers" },
    { icon: MapPinned, label: "Areas", url: "/ossg/admin/areas" },
    {
      icon: ReceiptText,
      label: "Clearance report",
      url: "/ossg/admin/clearances",
    },
    { icon: PenLine, label: "Signatures", url: "/ossg/admin/signatures" },
    { icon: Settings, label: "Settings", url: "/ossg/admin/settings" },
    { icon: ScrollText, label: "Audit log", url: "/ossg/admin/audit" },
  ].map((page) => ({
    ...page,
    section: "Administration",
    badge: undefined as string | undefined,
    badgeAttention: undefined as boolean | undefined,
  }));

  return me.isSuperAdmin ? [...everyone, ...administration] : everyone;
}
