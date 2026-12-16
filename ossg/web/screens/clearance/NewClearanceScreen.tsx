"use client";

import { useRouter } from "next/navigation";
import { mayClearDirectly } from "@/ossg/domain/clearance";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { SurveyorForm } from "@/ossg/web/components/clearance/SurveyorForm";
import { Notice, PageHeading, Panel } from "@/ossg/web/components/ui";

export default function NewClearanceScreen() {
  const router = useRouter();
  const me = useMe();
  if (!mayClearDirectly(me)) {
    return (
      <Notice>
        Only a Clearance Officer with direct route switched on can start one.
      </Notice>
    );
  }

  return (
    <div className="max-w-3xl">
      <PageHeading
        title="New direct Clearance"
        description="Start with the surveyor. The receipt and the plans come next."
      />
      <Panel title="The surveyor">
        <SurveyorForm
          submitLabel="Continue"
          onSubmit={async (details) => {
            const { id } = await ossgFetch<{ id: string }>("/clearances", {
              method: "POST",
              body: details,
            });
            router.push(`/ossg/clearance/${id}`);
          }}
        />
      </Panel>
    </div>
  );
}
