"use client";

/**
 * Enter coordinates, check what they describe, then confirm. Nothing is numbered
 * until the confirm button.
 */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { CasePreview } from "@/ossg/domain/cases";
import { COORDINATE_SYSTEMS, type CrsCode } from "@/ossg/domain/geometry";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice } from "@/ossg/web/components/ui";
import { PlanSketch } from "./PlanSketch";

export type ConfirmedCoordinates = {
  crs: CrsCode;
  coordinates: string;
  picks: Record<string, string>;
  values: Record<string, string>;
};

export function CoordinatesEditor({
  initialCrs = "EPSG:26331",
  confirmLabel,
  ready = true,
  previewPath = "/cases/preview",
  previewExtra,
  onConfirm,
}: {
  initialCrs?: CrsCode;
  confirmLabel: string;
  /** False while the rest of the form is incomplete. */
  ready?: boolean;
  /** The service's own "what would this give" call, and what else it takes. */
  previewPath?: string;
  previewExtra?: Record<string, string>;
  onConfirm: (input: ConfirmedCoordinates) => Promise<void>;
}) {
  const [crs, setCrs] = useState<CrsCode>(initialCrs);
  const [coordinates, setCoordinates] = useState("");
  const [checked, setChecked] = useState<{
    extra: string;
    preview: CasePreview;
  }>();
  // A check made with other choices no longer describes this entry.
  const extra = JSON.stringify(previewExtra ?? {});
  const preview = checked?.extra === extra ? checked.preview : undefined;
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** A changed entry has to be checked again. */
  function reset() {
    setChecked(undefined);
    setPicks({});
    setError("");
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const check = () =>
    run(async () => {
      const found = await ossgFetch<CasePreview>(previewPath, {
        method: "POST",
        body: { crs, coordinates, ...previewExtra },
      });
      setChecked({ extra, preview: found });
    });

  const unpicked = preview?.corners.some(
    (c, i) => c.match.kind === "ambiguous" && !picks[i]
  );
  const unanswered = preview?.asks.some((label) => !values[label]?.trim());

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        Coordinate system
        <select
          className={`${fieldClass} mt-1 block w-full max-w-sm`}
          value={crs}
          onChange={(e) => {
            setCrs(e.target.value as CrsCode);
            reset();
          }}
        >
          {COORDINATE_SYSTEMS.map((system) => (
            <option key={system.code} value={system.code}>
              {system.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Coordinates
        <textarea
          className={`${fieldClass} mt-1 block h-40 w-full py-2 font-mono`}
          placeholder={"easting,northing\n540000.000,720000.000\n…"}
          value={coordinates}
          onChange={(e) => {
            setCoordinates(e.target.value);
            reset();
          }}
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          One corner per line, in order round the parcel. Paste from AutoCAD or
          a spreadsheet, or load a CSV file.
        </span>
      </label>
      <input
        type="file"
        accept=".csv,.txt,text/csv,text/plain"
        aria-label="Load a CSV file"
        className="block max-w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:font-medium file:text-foreground"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          reset();
          if (file.size > 40_000) {
            setError("That file is too large for one parcel.");
            return;
          }
          setCoordinates(await file.text());
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={busy || !coordinates.trim()}
        onClick={check}
      >
        Check coordinates
      </Button>

      {error && <Notice>{error}</Notice>}

      {preview && (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-sm">
            <span className="font-semibold">{preview.areaName}</span> ·{" "}
            {preview.areaSqm.toLocaleString(undefined, {
              maximumFractionDigits: 3,
            })}{" "}
            sqm · {preview.corners.length} corners
          </p>
          {!preview.yours && (
            <Notice>
              This place is not in your area. Its Zonal Officer has to prepare
              the plan.
            </Notice>
          )}
          {preview.warnings?.map((warning) => (
            <Notice key={warning} tone="warning">
              {warning}
            </Notice>
          ))}
          <PlanSketch corners={preview.corners} />
          <ol className="divide-y divide-border rounded-md border border-border text-sm">
            {preview.corners.map((corner, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span className="font-mono text-xs">
                  {i + 1}. E {corner.easting.toFixed(3)} · N{" "}
                  {corner.northing.toFixed(3)}
                </span>
                {corner.match.kind === "ambiguous" ? (
                  <select
                    aria-label={`Pillar for corner ${i + 1}`}
                    className={fieldClass}
                    value={picks[i] ?? ""}
                    onChange={(e) =>
                      setPicks({ ...picks, [i]: e.target.value })
                    }
                  >
                    <option value="">Pick a pillar</option>
                    {corner.match.candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-muted-foreground">
                    {corner.match.kind === "registered"
                      ? `Already ${corner.match.label}`
                      : "New number"}
                  </span>
                )}
              </li>
            ))}
          </ol>
          {preview.asks.map((label) => (
            <label key={label} className="block text-sm font-medium">
              {label}
              <input
                className={`${fieldClass} mt-1 block w-full max-w-xs`}
                maxLength={20}
                value={values[label] ?? ""}
                onChange={(e) =>
                  setValues({ ...values, [label]: e.target.value })
                }
              />
            </label>
          ))}
          <Button
            type="button"
            disabled={
              busy || !ready || !preview.yours || unpicked || unanswered
            }
            onClick={() =>
              run(() => onConfirm({ crs, coordinates, picks, values }))
            }
          >
            {confirmLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
