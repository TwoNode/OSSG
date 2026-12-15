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
import { fieldClass, Notice, PageHeading } from "@/ossg/web/components/ui";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import type { OfficerView } from "@/ossg/domain/officers";
import { OSSG_ROLE_LABELS } from "@/ossg/domain/roles";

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
  const [officers, setOfficers] = useState<OfficerView[] | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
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
  const term = q.trim().toLowerCase();
  const shown = officers?.filter((o) =>
    `${o.firstName} ${o.lastName} ${o.email}`.toLowerCase().includes(term)
  );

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
      {message && <Notice tone="success">{message}</Notice>}

      <input
        className={`${fieldClass} mb-3 w-full sm:max-w-xs`}
        type="search"
        aria-label="Filter officers by name or email"
        placeholder="Filter by name or email"
        value={q}
        onChange={(e) => setParams({ q: e.target.value })}
      />
      <Card>
        <ul>
          {shown?.map((o) => (
            <li
              key={o.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border p-3 text-sm last:border-0"
            >
              <span className="min-w-0 flex-1 basis-56">
                <span className="font-medium">
                  {o.firstName} {o.lastName}
                </span>
                <span className="block break-all text-muted-foreground">
                  {o.email}
                </span>
              </span>
              <span className="min-w-0 flex-1 basis-56">
                {[
                  ...(o.isSuperAdmin ? ["Super Admin"] : []),
                  ...o.roles.map((r) => OSSG_ROLE_LABELS[r]),
                ].join(", ") || "No role"}
                {o.directRoute && (
                  <span className="block text-muted-foreground">
                    Direct Clearance route
                  </span>
                )}
              </span>
              <span className="w-16 text-muted-foreground">
                {!o.isActive ? "Off" : o.hasPassword ? "Active" : "Invited"}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing(o.id)}
              >
                Edit
              </Button>
            </li>
          ))}
        </ul>
        {shown?.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">
            No officer matches that.
          </p>
        )}
        {!officers && !error && (
          <p className="p-4 text-sm text-muted-foreground">Loading…</p>
        )}
      </Card>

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
              onSaved={async (note) => {
                setMessage(note);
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
