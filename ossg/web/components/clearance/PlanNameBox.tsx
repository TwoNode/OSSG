"use client";

/**
 * The name on a plan, before the Clearance is decided. It is read from the plan's
 * PDF when the PDF is added; the officer types it only when the PDF could not be
 * read, or corrects it.
 */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import { LONGEST_PLAN_NAME } from "@/ossg/domain/clearance";
import { fieldClass } from "@/ossg/web/components/ui";

export function PlanNameBox({
  position,
  current,
  disabled,
  onSave,
}: {
  position: number;
  current: string;
  disabled?: boolean;
  onSave: (name: string) => void;
}) {
  const [value, setValue] = useState(current);
  const changed = value.trim() !== current;
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && value.trim()) onSave(value.trim());
      }}
    >
      <label className="block text-sm font-medium">
        Name on plan {position}
        <input
          className={`${fieldClass} mt-1 block w-full min-w-64 max-w-md`}
          maxLength={LONGEST_PLAN_NAME}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          {current
            ? "Read from the PDF, as written there. Correct it if it is wrong."
            : "Needed before approval. It is read from the PDF; type it here if the PDF could not be read."}
        </span>
      </label>
      <Button type="submit" disabled={disabled || !changed || !value.trim()}>
        Save name
      </Button>
    </form>
  );
}
