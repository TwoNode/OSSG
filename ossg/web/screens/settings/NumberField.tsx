"use client";

import { fieldClass } from "@/ossg/web/components/ui";

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
}) {
  return (
    <label className="block min-w-0 text-xs text-muted-foreground">
      {label}
      <input
        type="number"
        step={step}
        min={0}
        className={`${fieldClass} mt-1 w-full text-foreground`}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? NaN : Number(e.target.value))
        }
      />
    </label>
  );
}
