"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CaseSaved } from "@/ossg/domain/cases";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { PillarTableEditor } from "@/ossg/web/components/revocation/PillarTableEditor";
import {
  fieldClass,
  Notice,
  PageHeading,
  Panel,
} from "@/ossg/web/components/ui";

export default function NewRevocationScreen() {
  const router = useRouter();
  const me = useMe();
  const [nameOnPlan, setName] = useState("");
  const [location, setLocation] = useState("");
  const [planNumber, setPlanNumber] = useState("");

  if (!me.roles.includes("REVOCATION_OFFICER_1")) {
    return <Notice>Only Revocation Officer 1 can prepare a new plan.</Notice>;
  }

  const field = (
    label: string,
    value: string,
    set: (value: string) => void,
    maxLength: number
  ) => (
    <label className="mt-3 block text-sm font-medium first:mt-0">
      {label}
      <input
        className={`${fieldClass} mt-1 block w-full`}
        maxLength={maxLength}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );

  return (
    <div>
      <PageHeading
        title="New Revocation plan"
        description="Pillar numbers and the plan number come from the offline work. Nothing is numbered here."
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Panel title="The plan">
          {field("Name on the plan", nameOnPlan, setName, 200)}
          {field("Location (optional)", location, setLocation, 300)}
          {field("Plan number (optional)", planNumber, setPlanNumber, 100)}
          <p className="mt-1 text-xs text-muted-foreground">
            Left empty, it is read from the PDF when you upload it.
          </p>
        </Panel>
        <Panel title="The parcel">
          <PillarTableEditor
            confirmLabel="Confirm and create"
            ready={!!nameOnPlan.trim()}
            onConfirm={async (input) => {
              const saved = await ossgFetch<CaseSaved>("/revocations", {
                method: "POST",
                body: {
                  ...input,
                  confirmed: true,
                  nameOnPlan: nameOnPlan.trim(),
                  location: location.trim() || undefined,
                  planNumber: planNumber.trim() || undefined,
                },
              });
              router.push(`/ossg/revocation/${saved.id}`);
            }}
          />
          {!nameOnPlan.trim() && (
            <p className="mt-2 text-xs text-muted-foreground">
              Enter the name on the plan to create it.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
