"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CaseSaved } from "@/ossg/domain/cases";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { PillarTableEditor } from "@/ossg/web/components/revocation/PillarTableEditor";
import { Notice, PageHeading, Panel } from "@/ossg/web/components/ui";

export default function NewRevocationScreen() {
  const router = useRouter();
  const me = useMe();

  if (!me.roles.includes("REVOCATION_OFFICER_1")) {
    return <Notice>Only Revocation Officer 1 can prepare a new plan.</Notice>;
  }

  return (
    <div>
      <PageHeading
        title="New Revocation plan"
        description="Pillar numbers come from the offline work. Nothing is numbered here. The name and the plan number are read from the PDF when you add it."
      />
      <Panel title="The parcel">
        <PillarTableEditor
          confirmLabel="Confirm and create"
          onConfirm={async (input) => {
            const saved = await ossgFetch<CaseSaved>("/revocations", {
              method: "POST",
              body: { ...input, confirmed: true },
            });
            router.push(`/ossg/revocation/${saved.id}`);
          }}
        />
      </Panel>
    </div>
  );
}
