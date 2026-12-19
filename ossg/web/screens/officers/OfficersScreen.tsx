"use client";

import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/ossg/host/web/ui";
import { Suspense, useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { OfficerForm } from "./OfficerForm";
import { Notice, PageHeading } from "@/ossg/web/components/ui";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
import { useViewMode } from "@/ossg/web/useViewMode";
import { useToast } from "@/ossg/web/components/Toast";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import {
  filterOfficers,
  OFFICER_STATUS_LABELS,
  officerStatus,
  SUPER_ADMIN_FILTER,
  type OfficerStatus,
  type OfficerView,
} from "@/ossg/domain/officers";
import { OSSG_ROLE_LABELS, OSSG_ROLES } from "@/ossg/domain/roles";

const ROLE_OPTIONS = [
  { value: SUPER_ADMIN_FILTER, label: "Super Admin" },
  ...OSSG_ROLES.map((r) => ({ value: r, label: OSSG_ROLE_LABELS[r] })),
];
const STATUS_OPTIONS = (
  Object.keys(OFFICER_STATUS_LABELS) as OfficerStatus[]
).map((value) => ({ value, label: OFFICER_STATUS_LABELS[value] }));

const rolesText = (o: OfficerView) =>
  [
    ...(o.isSuperAdmin ? ["Super Admin"] : []),
    ...o.roles.map((r) => OSSG_ROLE_LABELS[r]),
  ].join(", ") || "No role";

const initials = (o: OfficerView) =>
  `${o.firstName[0] ?? ""}${o.lastName[0] ?? ""}`.toUpperCase();

export default function OfficersScreen() {
  return (
    <Suspense>
      <Officers />
    </Suspense>
  );
}

function Officers() {
  const me = useMe();
  const [params, setParams] = useUrlSearch();
  const q = params.get("q") ?? "";
  const role =
    ROLE_OPTIONS.find((r) => r.value === params.get("role"))?.value ?? "";
  const status =
    STATUS_OPTIONS.find((r) => r.value === params.get("status"))?.value ?? "";
  const [view, setView] = useViewMode("officers", "officers");
  const [officers, setOfficers] = useState<OfficerView[] | null>(null);
  const [error, setError] = useState("");
  const toast = useToast();
  /** "new", an officer's id, or closed. */
  const [editing, setEditing] = useState<string | null>(null);

  const load = useCallback(
    () =>
      ossgFetch<OfficerView[]>("/officers")
        .then(setOfficers)
        .catch((e) => setError(errorText(e))),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const officer = officers?.find((o) => o.id === editing);
  const shown = officers
    ? filterOfficers(officers, { q, role, status })
    : undefined;

  return (
    <div>
      <PageHeading
        title="Officers"
        description="Accounts, roles and the areas each officer covers. A new officer is emailed a link to set a password."
        action={
          <Button onClick={() => setEditing("new")}>
            <UserPlus className="mr-2 h-4 w-4" /> Add officer
          </Button>
        }
      />
      {error && <Notice>{error}</Notice>}

      <CollectionToolbar
        search={{
          value: q,
          onChange: (value) => setParams({ q: value || null }),
          label: "Filter officers by name or email",
          placeholder: "Search name or email",
        }}
        filters={[
          {
            id: "role",
            label: "Role",
            allLabel: "All roles",
            value: role,
            options: ROLE_OPTIONS,
            onChange: (value) => setParams({ role: value || null }),
          },
          {
            id: "status",
            label: "Status",
            allLabel: "All statuses",
            value: status,
            options: STATUS_OPTIONS,
            onChange: (value) => setParams({ status: value || null }),
          },
        ]}
        view={view}
        onView={setView}
        summary={
          shown
            ? `${shown.length} of ${officers!.length} ${officers!.length === 1 ? "officer" : "officers"}`
            : undefined
        }
      />
      <Collection
        rows={shown}
        view={view}
        keyOf={(o) => o.id}
        empty="No officer matches that."
        renderRow={(o) => (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm">
            <span className="min-w-0 flex-1 basis-56">
              <span className="font-medium">
                {o.firstName} {o.lastName}
              </span>
              <span className="block break-all text-muted-foreground">
                {o.email}
              </span>
            </span>
            <span className="min-w-0 flex-1 basis-56">
              {rolesText(o)}
              {o.directRoute && (
                <span className="block text-muted-foreground">
                  Direct Clearance route
                </span>
              )}
            </span>
            <span className="w-16 text-muted-foreground">
              {OFFICER_STATUS_LABELS[officerStatus(o)]}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditing(o.id)}
            >
              Edit
            </Button>
          </div>
        )}
        renderCard={(o) => (
          <div className="flex h-full flex-col gap-3 p-3 text-sm">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F6B4F] text-sm font-bold text-white"
              >
                {initials(o)}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {o.firstName} {o.lastName}
                </span>
                <span className="block break-all text-muted-foreground">
                  {o.email}
                </span>
              </span>
            </div>
            <p className="flex-1">
              {rolesText(o)}
              {o.directRoute && (
                <span className="block text-muted-foreground">
                  Direct Clearance route
                </span>
              )}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {OFFICER_STATUS_LABELS[officerStatus(o)]}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing(o.id)}
              >
                Edit
              </Button>
            </div>
          </div>
        )}
      />

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {officer
                ? `${officer.firstName} ${officer.lastName}`
                : "Add officer"}
            </DialogTitle>
            <DialogDescription>
              {officer
                ? officer.email
                : "They will receive a set-password link."}
            </DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <OfficerForm
              key={editing}
              officer={officer}
              isSelf={officer?.id === me.id}
              onSaved={async (note, tone) => {
                toast(note, tone);
                setEditing(null);
                await load();
              }}
              onAreasSaved={load}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
