"use client";

/**
 * Revocation's coordinates and offline pillar numbers: read from pasted text into
 * a table, corrected by the officer, checked and confirmed before anything is saved.
 */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import { COORDINATE_SYSTEMS, type CrsCode } from "@/ossg/domain/geometry";
import {
  flagText,
  MAX_LABEL,
  type PillarRow,
  type RevocationPreview,
} from "@/ossg/domain/revocation";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { PlanSketch } from "@/ossg/web/components/regularization/PlanSketch";
import { fieldClass, Notice } from "@/ossg/web/components/ui";

/** As typed: a number being edited is not yet a number. */
type Draft = { label: string; easting: string; northing: string };

const asDraft = (rows: PillarRow[]): Draft[] =>
  rows.map((r) => ({
    label: r.label,
    easting: r.easting.toFixed(3),
    northing: r.northing.toFixed(3),
  }));

const asRows = (rows: Draft[]): PillarRow[] =>
  rows.map((r) => ({
    label: r.label.trim(),
    easting: Number(r.easting),
    northing: Number(r.northing),
  }));

const readable = (rows: Draft[]) =>
  rows.length >= 3 &&
  rows.every((r) => Number(r.easting) > 0 && Number(r.northing) > 0);

export function PillarTableEditor({
  initialCrs = "EPSG:26331",
  initialRows = [],
  caseId,
  confirmLabel,
  ready = true,
  onConfirm,
}: {
  initialCrs?: CrsCode;
  initialRows?: PillarRow[];
  /** Set when changing a saved plan, so it is not compared with itself. */
  caseId?: string;
  confirmLabel: string;
  /** False while the rest of the form is incomplete. */
  ready?: boolean;
  onConfirm: (input: { crs: CrsCode; rows: PillarRow[] }) => Promise<void>;
}) {
  const [crs, setCrs] = useState<CrsCode>(initialCrs);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Draft[]>(() => asDraft(initialRows));
  /** What the server said about the table as it stands; unset once it changes. */
  const [preview, setPreview] = useState<RevocationPreview>();
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** The fixed reader could not do all of it, so the AI reader is offered. */
  const [offerAi, setOfferAi] = useState(false);

  function change(next: Draft[]) {
    setRows(next);
    setPreview(undefined);
    setAgreed(false);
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

  const ask = (body: object) =>
    ossgFetch<RevocationPreview>("/revocations/preview", {
      method: "POST",
      body: { crs, caseId, ...body },
    });

  const show = (found: RevocationPreview) => {
    setRows(asDraft(found.rows));
    setPreview(found);
    setAgreed(false);
  };

  const read = (useAi: boolean) =>
    run(async () => {
      setOfferAi(!useAi);
      const found = await ask({ text, useAi });
      show(found);
      setOfferAi(!useAi && found.rows.some((r) => !r.label));
    });

  const check = () => run(async () => show(await ask({ rows: asRows(rows) })));

  const unnamed = rows.some((r) => !r.label.trim());
  const edit = (i: number, field: keyof Draft, value: string) =>
    change(rows.map((r, j) => (j === i ? { ...r, [field]: value } : r)));

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        Coordinate system
        <select
          className={`${fieldClass} mt-1 block w-full max-w-sm`}
          value={crs}
          onChange={(e) => {
            setCrs(e.target.value as CrsCode);
            change(rows);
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
        Pillar numbers and coordinates
        <textarea
          className={`${fieldClass} mt-1 block h-32 w-full py-2 font-mono`}
          placeholder={
            "pillar,easting,northing\nSC/LA AB1234,540000.000,720000.000\n…"
          }
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOfferAi(false);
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
          if (file.size > 40_000) {
            setError("That file is too large for one parcel.");
            return;
          }
          setText(await file.text());
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || !text.trim()}
          onClick={() => read(false)}
        >
          Read into the table
        </Button>
        {offerAi && (
          <Button
            type="button"
            variant="outline"
            disabled={busy || !text.trim()}
            onClick={() => read(true)}
          >
            Try reading with AI
          </Button>
        )}
      </div>

      {error && <Notice>{error}</Notice>}

      {rows.length > 0 && (
        <div className="space-y-3 border-t border-border pt-3">
          <ol className="space-y-2">
            {rows.map((row, i) => (
              <li
                key={i}
                className="grid grid-cols-[1.5rem_1fr_1fr_auto] items-center gap-2 text-sm sm:grid-cols-[1.5rem_2fr_1fr_1fr_auto]"
              >
                <span className="text-muted-foreground">{i + 1}.</span>
                <input
                  aria-label={`Pillar number of corner ${i + 1}`}
                  placeholder="Pillar number"
                  maxLength={MAX_LABEL}
                  className={`${fieldClass} col-span-2 w-full min-w-0 font-mono sm:col-span-1`}
                  value={row.label}
                  onChange={(e) => edit(i, "label", e.target.value)}
                />
                <span className="col-start-2 sm:col-start-auto">
                  <input
                    aria-label={`Easting of corner ${i + 1}`}
                    inputMode="decimal"
                    className={`${fieldClass} w-full min-w-0 font-mono`}
                    value={row.easting}
                    onChange={(e) => edit(i, "easting", e.target.value)}
                  />
                </span>
                <input
                  aria-label={`Northing of corner ${i + 1}`}
                  inputMode="decimal"
                  className={`${fieldClass} w-full min-w-0 font-mono`}
                  value={row.northing}
                  onChange={(e) => edit(i, "northing", e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove corner ${i + 1}`}
                  className="col-start-4 row-start-1 sm:col-start-auto sm:row-start-auto"
                  onClick={() => change(rows.filter((_, j) => j !== i))}
                >
                  ×
                </Button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                change([...rows, { label: "", easting: "", northing: "" }])
              }
            >
              Add a corner
            </Button>
            {!preview && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || !readable(rows)}
                onClick={check}
              >
                Check the table
              </Button>
            )}
          </div>
        </div>
      )}

      {preview && (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-sm">
            <span className="font-semibold">{preview.areaName}</span> ·{" "}
            {preview.areaSqm.toLocaleString(undefined, {
              maximumFractionDigits: 3,
            })}{" "}
            sqm · {preview.rows.length} corners
          </p>
          {!preview.yours && (
            <Notice>
              This place is not in your area. Its Revocation Officer 1 has to
              prepare the plan.
            </Notice>
          )}
          {preview.flags.length > 0 && (
            <Notice tone="warning">
              <p className="font-semibold">To look at (nothing is changed):</p>
              <ul className="mt-1 list-disc pl-5">
                {preview.flags.map((flag) => (
                  <li key={flagText(flag)} className="break-words">
                    {flagText(flag)}
                  </li>
                ))}
              </ul>
            </Notice>
          )}
          <PlanSketch
            corners={preview.rows}
            labels={preview.rows.map((r, i) => r.label || String(i + 1))}
          />
          {unnamed && (
            <Notice tone="warning">
              Type the pillar number of every corner.
            </Notice>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-[#0F6B4F]"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            I have checked every pillar number and coordinate against the
            source.
          </label>
          <Button
            type="button"
            disabled={busy || !ready || !preview.yours || unnamed || !agreed}
            onClick={() => run(() => onConfirm({ crs, rows: asRows(rows) }))}
          >
            {confirmLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
