"use client";

import { Button } from "@/ossg/host/web/ui";
import { ArrowUp, Plus, Trash2 } from "lucide-react";
import { NumberField } from "./NumberField";
import { fieldClass } from "@/ossg/web/components/ui";
import type { OssgSettingValue } from "@/ossg/domain/settings";

type Format = OssgSettingValue<"numbering.plan">["regularization"];
type Segment = Format["segments"][number];

const TYPE_LABELS: Record<Segment["type"], string> = {
  STATE: "State abbreviation",
  AREA: "LCDA or LGA abbreviation",
  SEQUENCE: "Running number",
  TEXT: "Fixed text",
  OFFICER: "Entered per plan",
};

const sample = (s: Segment, start: number) =>
  ({
    STATE: "LA",
    AREA: "OJD",
    SEQUENCE: String(start || 1),
    TEXT: s.value ?? "",
    OFFICER: `{${s.label ?? ""}}`,
  })[s.type];

export function PlanFormatEditor({
  title,
  value,
  onChange,
}: {
  title: string;
  value: Format;
  onChange: (next: Format) => void;
}) {
  const setSegment = (i: number, patch: Partial<Segment>) =>
    onChange({
      ...value,
      segments: value.segments.map((s, j) =>
        j === i ? { ...s, ...patch } : s
      ),
    });

  return (
    <fieldset className="rounded-lg border p-3 border-border">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[#0F6B4F]"
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
        Generate a plan number
      </label>
      <p className="my-2 break-all rounded-md bg-muted px-2 py-1 font-mono text-xs">
        {value.segments
          .filter((s) => s.enabled)
          .map((s) => sample(s, value.start))
          .join("/") || "—"}
      </p>
      <ul className="space-y-2">
        {value.segments.map((segment, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#0F6B4F]"
              aria-label={`Use part ${i + 1}`}
              checked={segment.enabled}
              onChange={(e) => setSegment(i, { enabled: e.target.checked })}
            />
            <select
              className={`${fieldClass} w-52 max-w-full`}
              aria-label={`Kind of part ${i + 1}`}
              value={segment.type}
              onChange={(e) =>
                setSegment(i, { type: e.target.value as Segment["type"] })
              }
            >
              {Object.entries(TYPE_LABELS).map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>
            {(segment.type === "TEXT" || segment.type === "OFFICER") && (
              <input
                className={`${fieldClass} w-40`}
                aria-label={segment.type === "TEXT" ? "Text" : "Name"}
                placeholder={segment.type === "TEXT" ? "Text" : "Name"}
                value={
                  (segment.type === "TEXT" ? segment.value : segment.label) ??
                  ""
                }
                onChange={(e) =>
                  setSegment(
                    i,
                    segment.type === "TEXT"
                      ? { value: e.target.value }
                      : { label: e.target.value }
                  )
                }
              />
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Move part ${i + 1} up`}
              disabled={i === 0}
              onClick={() => {
                const next = [...value.segments];
                [next[i - 1], next[i]] = [next[i], next[i - 1]];
                onChange({ ...value, segments: next });
              }}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Remove part ${i + 1}`}
              onClick={() =>
                onChange({
                  ...value,
                  segments: value.segments.filter((_, j) => j !== i),
                })
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onChange({
              ...value,
              segments: [
                ...value.segments,
                { type: "TEXT", value: "", enabled: true },
              ],
            })
          }
        >
          <Plus className="mr-1 h-4 w-4" /> Add part
        </Button>
        <div className="w-40">
          <NumberField
            label="Start running number at"
            value={value.start}
            onChange={(start) => onChange({ ...value, start })}
          />
        </div>
      </div>
    </fieldset>
  );
}
