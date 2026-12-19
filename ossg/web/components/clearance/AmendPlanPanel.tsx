"use client";

/**
 * Changing a plan after its numbers were given: the name on the plan, the
 * property type and plan number values, and the coordinates. The officer checks
 * what the change would do (the plan number and each corner's pillar number,
 * nothing is saved), then saves it and reprints the Result sheet. Used for a
 * direct Clearance and for an application from Surfboard.
 */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  LONGEST_PLAN_NAME,
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPES,
  type AmendPreview,
  type CornerChange,
  type PlanValue,
  type PropertyType,
} from "@/ossg/domain/clearance";
import { COORDINATE_SYSTEMS, type CrsCode } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { ConfirmButton } from "@/ossg/web/components/ConfirmButton";
import { fieldClass, Notice } from "@/ossg/web/components/ui";

export type AmendablePlan = {
  id: string;
  position: number;
  propertyType: PropertyType;
  values: PlanValue[];
  crs: CrsCode;
  corners: Point[];
  nameOnPlan: string;
  planNumber: string | null;
};

const cornersText = (corners: Point[]) =>
  "easting,northing\n" +
  corners.map((c) => `${c.easting},${c.northing}`).join("\n");

/** What a corner's pillar number does, in words. */
export function changeText(change: CornerChange): string {
  switch (change.kind) {
    case "kept":
      return `Keeps ${change.label}`;
    case "moved":
      return `${change.label} moves here`;
    case "registered":
      return `Already ${change.label}`;
    case "new":
      return `New number ${change.label}`;
    case "ambiguous":
      return "Pick a pillar";
    case "pending":
      return "Check again after picking";
  }
}

export function AmendPlanPanel({
  plan,
  asks,
  version,
  base,
  resultHref,
  onSaved,
}: {
  plan: AmendablePlan;
  /** What each property type's plan number asks for. */
  asks: Record<PropertyType, string[]>;
  /** The Clearance's version when it was read. */
  version: number;
  /** "/clearances/<id>" or "/surfboard-clearance/<id>". */
  base: string;
  /** Where the reprinted Result sheet opens. */
  resultHref: string;
  onSaved: () => Promise<void>;
}) {
  const initial = cornersText(plan.corners);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(plan.nameOnPlan);
  const [propertyType, setPropertyType] = useState(plan.propertyType);
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(plan.values.map((v) => [v.label, v.value]))
  );
  const [crs, setCrs] = useState<CrsCode>(plan.crs);
  const [coordinates, setCoordinates] = useState(initial);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<{
    key: string;
    preview: AmendPreview;
  }>();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const moved = coordinates.trim() !== initial.trim() || crs !== plan.crs;
  const labels = asks[propertyType];
  const body = {
    version,
    propertyType,
    values: Object.fromEntries(labels.map((l) => [l, values[l] ?? ""])),
    nameOnPlan: name,
    ...(moved ? { crs, coordinates, picks } : {}),
  };
  // A check made with other entries no longer describes this form. A pick is
  // not an entry: it is made on the check, and the next check uses it.
  const key = JSON.stringify({ ...body, picks: undefined });
  const preview = checked?.key === key ? checked.preview : undefined;
  const unpicked = preview?.corners.some(
    (c, i) => c.change.kind === "ambiguous" && !picks[String(i)]
  );
  const ready =
    name.trim().length > 0 &&
    labels.every((l) => (values[l] ?? "").trim().length > 0);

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
      const shown = await ossgFetch<AmendPreview>(
        `${base}/plans/${plan.id}/amend/preview`,
        { method: "POST", body }
      );
      setChecked({ key, preview: shown });
    });

  const save = () =>
    run(async () => {
      await ossgFetch(`${base}/plans/${plan.id}/amend`, {
        method: "POST",
        body,
      });
      setSaved(true);
      setOpen(false);
      setChecked(undefined);
      setPicks({});
      await onSaved();
    });

  if (!open) {
    return (
      <div className="mt-4 space-y-2 border-t border-border pt-3">
        {saved && (
          <Notice tone="success">
            Saved. The Result sheet shows the new numbers; print it again.
          </Notice>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSaved(false);
              setName(plan.nameOnPlan);
              setPropertyType(plan.propertyType);
              setValues(
                Object.fromEntries(plan.values.map((v) => [v.label, v.value]))
              );
              setCrs(plan.crs);
              setCoordinates(initial);
              setPicks({});
              setChecked(undefined);
              setError("");
              setOpen(true);
            }}
          >
            Change this plan
          </Button>
          <Button asChild type="button" variant="outline" size="sm">
            <a href={resultHref} target="_blank" rel="noreferrer">
              Result sheet
            </a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3 border-t border-border pt-3">
      <p className="text-sm font-medium">Change plan {plan.position}</p>
      <label className="block text-sm font-medium">
        Name on the plan
        <input
          className={`${fieldClass} mt-1 block w-full max-w-md`}
          maxLength={LONGEST_PLAN_NAME}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          As it is written on the PDF.
        </span>
      </label>
      <label className="block text-sm font-medium">
        Property type
        <select
          className={`${fieldClass} mt-1 block w-full max-w-xs`}
          value={propertyType}
          onChange={(e) => setPropertyType(e.target.value as PropertyType)}
        >
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {PROPERTY_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
      </label>
      {labels.map((label) => (
        <label key={label} className="block text-sm font-medium">
          {label}
          <input
            className={`${fieldClass} mt-1 block w-full max-w-xs`}
            maxLength={20}
            value={values[label] ?? ""}
            onChange={(e) => setValues({ ...values, [label]: e.target.value })}
          />
        </label>
      ))}
      <label className="block text-sm font-medium">
        Coordinate system
        <select
          className={`${fieldClass} mt-1 block w-full max-w-sm`}
          value={crs}
          onChange={(e) => setCrs(e.target.value as CrsCode)}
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
          value={coordinates}
          onChange={(e) => setCoordinates(e.target.value)}
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          One corner per line, in order round the parcel. With the same number
          of corners every pillar number stays. Fewer corners leave the last
          numbers unused; more corners get new numbers.
        </span>
      </label>
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || !ready}
          onClick={check}
        >
          Check the change
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
      </div>

      {preview && (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-sm">
            Plan number{" "}
            <span className="break-all font-mono font-semibold">
              {preview.planNumber.before ?? "none"}
            </span>
            {preview.planNumber.after !== null &&
              preview.planNumber.after !== preview.planNumber.before && (
                <>
                  {" "}
                  becomes{" "}
                  <span className="break-all font-mono font-semibold">
                    {preview.planNumber.after}
                  </span>
                </>
              )}
            {preview.planNumber.after === preview.planNumber.before &&
              " stays the same"}
            .
          </p>
          <p className="text-sm text-muted-foreground">
            {preview.areaName} ·{" "}
            {preview.areaSqm.toLocaleString(undefined, {
              maximumFractionDigits: 3,
            })}{" "}
            sqm
          </p>
          {preview.notices.map((notice) => (
            <Notice key={notice} tone="warning">
              {notice}
            </Notice>
          ))}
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
                {corner.change.kind === "ambiguous" ? (
                  <select
                    aria-label={`Pillar for corner ${i + 1}`}
                    className={fieldClass}
                    value={picks[String(i)] ?? ""}
                    onChange={(e) =>
                      setPicks({ ...picks, [String(i)]: e.target.value })
                    }
                  >
                    <option value="">Pick a pillar</option>
                    {corner.change.candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-muted-foreground">
                    {changeText(corner.change)}
                  </span>
                )}
              </li>
            ))}
          </ol>
          {unpicked ? (
            <p className="text-sm text-muted-foreground">
              Pick a pillar for each marked corner, then check again.
            </p>
          ) : preview.planNumber.after === null ? (
            <p className="text-sm text-muted-foreground">
              Check the change again to see the numbers.
            </p>
          ) : (
            <ConfirmButton
              variant="default"
              label="Save the change"
              question="Save this change? The plan number and pillar numbers above replace the ones on the plan, and the Result sheet shows them."
              confirmLabel="Yes, save"
              disabled={busy}
              onConfirm={() => void save()}
            />
          )}
        </div>
      )}
    </div>
  );
}
