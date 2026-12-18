"use client";

import { LayoutGrid, List } from "lucide-react";
import type { ViewMode } from "@/ossg/web/viewMode";

const MODES = [
  { mode: "list", label: "List view", Icon: List },
  { mode: "grid", label: "Grid view", Icon: LayoutGrid },
] as const;

/** The switch between a table as a list and as a grid. */
export function ViewToggle({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="View"
      className="inline-flex rounded-lg border border-border p-0.5 print:hidden"
    >
      {MODES.map(({ mode, label, Icon }) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          aria-label={label}
          title={label}
          onClick={() => onChange(mode)}
          className={`flex h-8 w-9 items-center justify-center rounded-md ${value === mode ? "bg-[#0F6B4F] text-white" : "text-muted-foreground hover:bg-muted"}`}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}
