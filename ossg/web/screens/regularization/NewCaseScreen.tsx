"use client";

import { useRouter } from "next/navigation";
import { useMe } from "@/ossg/web/session";
import type { CaseSaved } from "@/ossg/domain/cases";
import { ossgFetch } from "@/ossg/web/apiClient";
import { CoordinatesEditor } from "@/ossg/web/components/regularization/CoordinatesEditor";
import { Notice, PageHeading, Panel } from "@/ossg/web/components/ui";

export default function NewCaseScreen() {
  const router = useRouter();
  const me = useMe();

  if (!me.roles.includes("ZONAL_OFFICER")) {
    return <Notice>Only a Zonal Officer can prepare a new plan.</Notice>;
  }

  return (
    <div>
      <PageHeading
        title="New Regularization plan"
        description="Pillar numbers and the plan number are given when you create it. The name on the plan is read from its PDF when you add it."
      />
      <Panel title="The parcel">
        <CoordinatesEditor
          confirmLabel="Give numbers and create"
          onConfirm={async (input) => {
            const saved = await ossgFetch<CaseSaved>("/cases", {
              method: "POST",
              body: input,
            });
            router.push(`/ossg/regularization/${saved.id}`);
          }}
        />
      </Panel>
    </div>
  );
}
