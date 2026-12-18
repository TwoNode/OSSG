"use client";

import { useState } from "react";
import type { OfficerView } from "@/ossg/domain/officers";
import {
  AREA_ROLES,
  OSSG_ROLE_LABELS,
  OSSG_ROLES,
  type OssgRoleName,
} from "@/ossg/domain/roles";
import { Button } from "@/ossg/host/web/ui";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice } from "@/ossg/web/components/ui";
import { AreaAssignment } from "./AreaAssignment";

type Draft = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  isSuperAdmin: boolean;
  directRoute: boolean;
  isActive: boolean;
  roles: OssgRoleName[];
};

const blank: Draft = {
  email: "",
  firstName: "",
  lastName: "",
  phone: "",
  isSuperAdmin: false,
  directRoute: false,
  isActive: true,
  roles: [],
};

export function OfficerForm({
  officer,
  isSelf,
  onSaved,
  onAreasSaved,
}: {
  officer?: OfficerView;
  isSelf: boolean;
  /** `warning` when it saved but something still needs doing (the email did not send). */
  onSaved: (note: string, tone?: "success" | "warning") => void;
  onAreasSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(
    officer ? { ...officer, phone: officer.phone ?? "" } : blank
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const run = async (work: () => Promise<string | [string, "warning"]>) => {
    setBusy(true);
    setError("");
    try {
      const done = await work();
      if (Array.isArray(done)) onSaved(done[0], done[1]);
      else onSaved(done);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const { email, isActive, ...rest } = draft;
      const body = {
        firstName: rest.firstName,
        lastName: rest.lastName,
        phone: rest.phone || null,
        isSuperAdmin: rest.isSuperAdmin,
        directRoute: rest.directRoute,
        roles: rest.roles,
      };
      if (officer) {
        await ossgFetch(`/officers/${officer.id}`, {
          method: "PATCH",
          body: { ...body, isActive },
        });
        return "Officer saved.";
      }
      const { emailSent } = await ossgFetch<{ emailSent: boolean }>(
        "/officers",
        { method: "POST", body: { email, ...body } }
      );
      return emailSent
        ? "Officer added and emailed."
        : ([
            "Officer added, but the email did not send. Open the officer and send the link again.",
            "warning",
          ] as [string, "warning"]);
    });

  const check = (
    label: string,
    checked: boolean,
    onChange: (v: boolean) => void,
    disabled = false
  ) => (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[#0F6B4F]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );

  const areaRoles = officer
    ? officer.roles.filter((r) => AREA_ROLES.includes(r))
    : [];

  return (
    <div className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["firstName", "First name"],
            ["lastName", "Last name"],
            ["email", "Email"],
            ["phone", "Phone (optional)"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="text-sm">
            {label}
            <input
              className={`${fieldClass} mt-1 w-full`}
              type={key === "email" ? "email" : "text"}
              value={draft[key]}
              disabled={key === "email" && !!officer}
              onChange={(e) => set(key, e.target.value)}
            />
          </label>
        ))}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Roles</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {OSSG_ROLES.map((role) => (
            <span key={role}>
              {check(OSSG_ROLE_LABELS[role], draft.roles.includes(role), (on) =>
                set(
                  "roles",
                  on
                    ? [...draft.roles, role]
                    : draft.roles.filter((r) => r !== role)
                )
              )}
            </span>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2 border-t pt-3 border-border">
        {draft.roles.includes("CLEARANCE_OFFICER") &&
          check(
            "May use the direct Clearance route and approve without charting",
            draft.directRoute,
            (v) => set("directRoute", v)
          )}
        {check(
          "Super Admin (officers, areas, settings)",
          draft.isSuperAdmin,
          (v) => set("isSuperAdmin", v),
          isSelf
        )}
        {officer &&
          check(
            "Account active",
            draft.isActive,
            (v) => set("isActive", v),
            isSelf
          )}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {officer && officer.isActive && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { emailSent } = await ossgFetch<{ emailSent: boolean }>(
                  `/officers/${officer.id}/invite`,
                  { method: "POST" }
                );
                if (!emailSent) throw new Error("The email did not send.");
                return "A new set-password link was emailed.";
              })
            }
          >
            Send password link
          </Button>
        )}
        <Button
          disabled={busy || !draft.firstName || !draft.lastName || !draft.email}
          onClick={save}
        >
          {officer ? "Save" : "Add officer"}
        </Button>
      </div>

      {officer &&
        officer.isActive &&
        areaRoles.map((role) => (
          <AreaAssignment
            key={role}
            officer={officer}
            role={role}
            onSaved={onAreasSaved}
          />
        ))}
      {officer && areaRoles.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Areas can be assigned after saving a Zonal, Examination or Revocation
          role.
        </p>
      )}
    </div>
  );
}
