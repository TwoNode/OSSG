"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { CaseDetail } from "@/ossg/domain/cases";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Panel } from "@/ossg/web/components/ui";

/** The offline plan number: read from the PDF, corrected here. */
export function PlanNumberPanel({
  plan,
  onDone,
}: {
  plan: CaseDetail;
  onDone: (outcome: { done?: string; error?: string }) => Promise<unknown>;
}) {
  const [value, setValue] = useState(plan.planNumber ?? "");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await ossgFetch(`/revocations/${plan.id}/plan-number`, {
        method: "PUT",
        body: { planNumber: value, version: plan.version },
      });
      await onDone({ done: "Plan number saved." });
    } catch (e) {
      await onDone({ error: errorText(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="Plan number"
      description="The one from the offline work. Check it against the drawing."
    >
      <form onSubmit={save} className="flex flex-wrap gap-2">
        <input
          aria-label="Plan number"
          className={`${fieldClass} min-w-0 flex-1`}
          maxLength={100}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={saving || !value.trim() || value.trim() === plan.planNumber}
        >
          Save
        </Button>
      </form>
    </Panel>
  );
}
