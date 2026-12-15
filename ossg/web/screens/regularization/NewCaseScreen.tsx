"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMe } from "@/ossg/web/session";
import type { CaseSaved } from "@/ossg/domain/cases";
import { ossgFetch } from "@/ossg/web/apiClient";
import { CoordinatesEditor } from "@/ossg/web/components/regularization/CoordinatesEditor";
import {
  fieldClass,
  Notice,
  PageHeading,
  Panel,
} from "@/ossg/web/components/ui";

export default function NewCaseScreen() {
  const router = useRouter();
  const [nameOnPlan, setName] = useState("");
  const [location, setLocation] = useState("");
  const me = useMe();

  if (!me.roles.includes("ZONAL_OFFICER")) {
    return <Notice>Only a Zonal Officer can prepare a new plan.</Notice>;
  }

  return (
    <div>
      <PageHeading
        title="New Regularization plan"
        description="Pillar numbers and the plan number are given when you create it."
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Panel title="The plan">
          <label className="block text-sm font-medium">
            Name on the plan
            <input
              className={`${fieldClass} mt-1 block w-full`}
              maxLength={200}
              value={nameOnPlan}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="mt-3 block text-sm font-medium">
            Location (optional)
            <input
              className={`${fieldClass} mt-1 block w-full`}
              maxLength={300}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </label>
        </Panel>
        <Panel title="The parcel">
          <CoordinatesEditor
            confirmLabel="Give numbers and create"
            ready={!!nameOnPlan.trim()}
            onConfirm={async (input) => {
              const saved = await ossgFetch<CaseSaved>("/cases", {
                method: "POST",
                body: {
                  ...input,
                  nameOnPlan: nameOnPlan.trim(),
                  location: location.trim() || undefined,
                },
              });
              router.push(`/ossg/regularization/${saved.id}`);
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
