"use client";

import { Button } from "@/ossg/host/web/ui";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { Notice } from "@/ossg/web/components/ui";
import { NumberField } from "./NumberField";
import { feeForArea, type FeeBand, type FeeSchedule } from "@/ossg/domain/fees";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/** The fee table: edit by hand or fill from the Office's CSV, then check an area against it. */
export function FeeEditor({
  value,
  onChange,
}: {
  value: FeeSchedule;
  onChange: (next: FeeSchedule) => void;
}) {
  const [error, setError] = useState("");
  const [area, setArea] = useState(2500);
  const setBand = (i: number, patch: Partial<FeeBand>) =>
    onChange({
      ...value,
      bands: value.bands.map((b, j) => (j === i ? { ...b, ...patch } : b)),
    });

  const upload = async (file: File) => {
    setError("");
    try {
      const { bands } = await ossgFetch<{ bands: FeeBand[] }>(
        "/settings/fees-csv",
        { method: "POST", body: { csv: await file.text() } }
      );
      onChange({ ...value, bands });
    } catch (e) {
      setError(errorText(e));
    }
  };

  let preview: string;
  try {
    const fee = feeForArea(value, area);
    preview = `${fee.area.toLocaleString()} sqm: clearance ${naira(fee.clearance)} + charting ${naira(fee.charting)} = ${naira(fee.total)}`;
  } catch (e) {
    preview = errorText(e);
  }

  return (
    <div className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <label className="block text-sm">
        Upload CSV (area range, clearance fee, charting fee)
        <input
          type="file"
          accept=".csv,text/csv"
          className="mt-1 block w-full text-sm"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </label>

      <div className="max-h-96 space-y-2 overflow-y-auto">
        {value.bands.map((band, i) => (
          <div
            key={i}
            className="grid grid-cols-2 items-end gap-2 rounded-md border p-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] border-border"
          >
            <NumberField
              label="From (sqm)"
              value={band.from}
              onChange={(from) => setBand(i, { from })}
            />
            <NumberField
              label="To (sqm)"
              value={band.to}
              onChange={(to) => setBand(i, { to })}
            />
            <NumberField
              label="Clearance (₦)"
              value={band.clearance}
              onChange={(clearance) => setBand(i, { clearance })}
            />
            <NumberField
              label="Charting (₦)"
              value={band.charting}
              onChange={(charting) => setBand(i, { charting })}
            />
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Remove row ${i + 1}`}
              onClick={() =>
                onChange({
                  ...value,
                  bands: value.bands.filter((_, j) => j !== i),
                })
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          const last = value.bands[value.bands.length - 1];
          const from = last ? last.to + 1 : 1;
          onChange({
            ...value,
            bands: [
              ...value.bands,
              {
                from,
                to: from + value.step.size - 1,
                clearance: (last?.clearance ?? 0) + value.step.clearance,
                charting: (last?.charting ?? 0) + value.step.charting,
              },
            ],
          });
        }}
      >
        <Plus className="mr-1 h-4 w-4" /> Add row
      </Button>

      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="mb-1 text-sm font-medium">
          Past the last row, each further block adds
        </legend>
        <NumberField
          label="Block size (sqm)"
          value={value.step.size}
          onChange={(size) =>
            onChange({ ...value, step: { ...value.step, size } })
          }
        />
        <NumberField
          label="Clearance (₦)"
          value={value.step.clearance}
          onChange={(clearance) =>
            onChange({ ...value, step: { ...value.step, clearance } })
          }
        />
        <NumberField
          label="Charting (₦)"
          value={value.step.charting}
          onChange={(charting) =>
            onChange({ ...value, step: { ...value.step, charting } })
          }
        />
      </fieldset>

      <div className="rounded-md bg-muted p-3">
        <NumberField
          label="Try an area (sqm)"
          value={area}
          step={0.001}
          onChange={setArea}
        />
        <p className="mt-2 text-sm">{preview}</p>
      </div>
    </div>
  );
}
