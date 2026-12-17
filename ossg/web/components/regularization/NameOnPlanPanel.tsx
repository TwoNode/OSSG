"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { CaseDetail } from "@/ossg/domain/cases";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Panel } from "@/ossg/web/components/ui";

/** The name on the plan: read from the PDF when it is added, typed here if it could not be. */
export function NameOnPlanPanel({
  plan,
  onDone,
}: {
  plan: CaseDetail;
  onDone: (outcome: { done?: string; error?: string }) => Promise<unknown>;
}) {
  const [value, setValue] = useState(plan.nameOnPlan);
  const [saving, setSaving] = useState(false);
  const hasPdf = plan.documents.some((d) => d.kind === "PDF");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await ossgFetch(`/cases/${plan.id}/name`, {
        method: "PUT",
        body: { nameOnPlan: value, version: plan.version },
      });
      await onDone({ done: "Name saved." });
    } catch (e) {
      await onDone({ error: errorText(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="Name on the plan"
      description={
        plan.nameOnPlan
          ? "Read from the PDF. Check it against the plan."
          : hasPdf
            ? "The PDF's title block could not be read. Type the name as written on the plan. The plan cannot be sent on without it."
            : "Added automatically from the plan's PDF. If it cannot be read, type it here. The plan cannot be sent on without it."
      }
    >
      <form onSubmit={save} className="flex flex-wrap gap-2">
        <input
          aria-label="Name on the plan"
          className={`${fieldClass} min-w-0 flex-1`}
          maxLength={200}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={saving || !value.trim() || value.trim() === plan.nameOnPlan}
        >
          Save
        </Button>
      </form>
    </Panel>
  );
}
