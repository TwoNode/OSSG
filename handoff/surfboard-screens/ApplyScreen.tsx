"use client";

/** The surveyor chooses plans and a Layout Plan, sees the fee, pays and submits. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type {
  ApplicationInput,
  ApplicationPreview,
  ApplyOptions,
} from "@/ossg/domain/applicationViews";
import {
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
  type PropertyType,
} from "@/ossg/domain/clearance";
import { COORDINATE_SYSTEMS, type CrsCode } from "@/ossg/domain/geometry";
import { LOCK_TEXT } from "@/ossg/domain/surfboardClearance";
import { errorText, surveyorFetch } from "@/ossg/web/apiClient";
import { naira } from "@/ossg/web/components/application/StageBadge";
import {
  Notice,
  PageHeading,
  Panel,
  fieldClass,
} from "@/ossg/web/components/ui";

type Setup = {
  crs: CrsCode;
  coordinates: string;
  values: Record<string, string>;
};

const emptySetup = (): Setup => ({
  crs: "EPSG:26331",
  coordinates: "",
  values: {},
});

export default function ApplyScreen() {
  const router = useRouter();
  const [options, setOptions] = useState<ApplyOptions>();
  const [search, setSearch] = useState("");
  const [propertyType, setPropertyType] = useState<PropertyType>("PLOT");
  const [layoutPlanId, setLayoutPlanId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [setups, setSetups] = useState<Record<string, Setup>>({});
  const [preview, setPreview] = useState<ApplicationPreview>();
  const [lasg, setLasg] = useState("");
  const [remita, setRemita] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      surveyorFetch<ApplyOptions>(
        `/options?search=${encodeURIComponent(search)}`
      )
        .then((o) => current && setOptions(o))
        .catch((e) => current && setError(errorText(e)));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search]);

  const setup = (id: string) => setups[id] ?? emptySetup();
  const change = (id: string, next: Partial<Setup>) =>
    setSetups((all) => ({ ...all, [id]: { ...setup(id), ...next } }));
  const toggle = (id: string) =>
    setSelected((all) =>
      all.includes(id) ? all.filter((x) => x !== id) : [...all, id]
    );

  const application = (): ApplicationInput => ({
    propertyType,
    layoutPlanId,
    plans: selected.map((planId) => {
      const s = setup(planId);
      return {
        planId,
        crs: s.crs,
        coordinates: s.coordinates.trim() || undefined,
        values: s.values,
      };
    }),
  });

  async function check() {
    setBusy(true);
    setError("");
    try {
      setPreview(
        await surveyorFetch<ApplicationPreview>("/preview", {
          method: "POST",
          body: application(),
        })
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const { id } = await surveyorFetch<{ id: string }>("", {
        method: "POST",
        body: {
          application: application(),
          receipts: {
            lasgReceiptUrl: lasg.trim(),
            remitaReceiptUrl: remita.trim(),
          },
        },
      });
      router.push(`/surfboard/dashboard/clearance/${id}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const asks = options?.asks[propertyType] ?? [];
  const layouts = options?.plans.filter((p) => p.layoutProblems.length === 0);
  const ready =
    selected.length > 0 &&
    layoutPlanId &&
    !selected.includes(layoutPlanId) &&
    options?.blockers.length === 0;

  return (
    <div className="mx-auto max-w-3xl p-4">
      <PageHeading
        title="Apply for Clearance"
        description="Choose the plans, the Layout Plan they belong to, and pay once for the application."
        action={
          <Button asChild variant="outline">
            <Link href="/surfboard/dashboard/clearance">My applications</Link>
          </Button>
        }
      />
      {error && <Notice>{error}</Notice>}
      {options && options.blockers.length > 0 && (
        <Notice tone="warning">
          Clearance applications are not open yet. The Office is still setting
          up.
        </Notice>
      )}

      {!preview ? (
        <div className="space-y-4">
          <Panel title="1. The Layout Plan">
            <p className="mb-2 text-sm text-muted-foreground">
              {options?.notice.layoutLock}
            </p>
            <select
              className={`${fieldClass} w-full`}
              aria-label="Layout Plan"
              value={layoutPlanId}
              onChange={(e) => setLayoutPlanId(e.target.value)}
            >
              <option value="">Choose the Layout Plan</option>
              {layouts?.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  disabled={selected.includes(p.id)}
                >
                  {p.planNumber} · {p.surveyTitle}
                </option>
              ))}
            </select>
            {options && layouts?.length === 0 && (
              <p className="mt-2 text-sm">
                You have no approved or provisional layout plan in Surfboard.
              </p>
            )}
          </Panel>

          <Panel title="2. The plans">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <select
                className={fieldClass}
                aria-label="Property type"
                value={propertyType}
                onChange={(e) => {
                  setPropertyType(e.target.value as PropertyType);
                  setSetups({});
                }}
              >
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {PROPERTY_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <input
                className={`${fieldClass} min-w-0 flex-1`}
                aria-label="Search your plans"
                placeholder="Search by plan number or title"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {!options ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <ul className="divide-y divide-border">
                {options.plans.map((plan) => {
                  const blocked = plan.problems.length > 0;
                  return (
                    <li key={plan.id} className="py-2">
                      <label className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          className="mt-1"
                          disabled={blocked || plan.id === layoutPlanId}
                          checked={selected.includes(plan.id)}
                          onChange={() => toggle(plan.id)}
                          aria-label={`Choose ${plan.planNumber}`}
                        />
                        <span className="min-w-0">
                          <span className="block break-all font-mono text-sm font-semibold">
                            {plan.planNumber}
                          </span>
                          <span className="block break-words text-sm text-muted-foreground">
                            {plan.surveyTitle} · {plan.planType} · deeded{" "}
                            {plan.deededArea}
                          </span>
                          {blocked && (
                            <span className="block text-sm text-amber-700 dark:text-amber-300">
                              {plan.lock
                                ? LOCK_TEXT[plan.lock]
                                : plan.problems[0]}
                            </span>
                          )}
                        </span>
                      </label>
                      {selected.includes(plan.id) && (
                        <div className="ml-7 mt-2 space-y-2 rounded-md border border-border p-3">
                          <select
                            className={`${fieldClass} w-full`}
                            aria-label={`Coordinate system of ${plan.planNumber}`}
                            value={setup(plan.id).crs}
                            onChange={(e) =>
                              change(plan.id, {
                                crs: e.target.value as CrsCode,
                              })
                            }
                          >
                            {COORDINATE_SYSTEMS.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <textarea
                            className="min-h-24 w-full rounded-md border border-border bg-background p-2 font-mono text-xs"
                            aria-label={`Coordinates of ${plan.planNumber}`}
                            placeholder={
                              plan.hasCoordinates
                                ? "Leave empty to use the pillar coordinates saved on the plan, or paste easting,northing lines"
                                : "Paste easting,northing lines: the plan has none saved"
                            }
                            value={setup(plan.id).coordinates}
                            onChange={(e) =>
                              change(plan.id, { coordinates: e.target.value })
                            }
                          />
                          {asks.map((name) => (
                            <label key={name} className="block text-sm">
                              {name}
                              <input
                                className={`${fieldClass} mt-1 w-full`}
                                value={setup(plan.id).values[name] ?? ""}
                                onChange={(e) =>
                                  change(plan.id, {
                                    values: {
                                      ...setup(plan.id).values,
                                      [name]: e.target.value,
                                    },
                                  })
                                }
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {options && options.plans.length === 0 && (
              <p className="text-sm">No plans found.</p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Up to {options?.maxPlans ?? 20} plans in one application.
            </p>
          </Panel>

          <Button type="button" disabled={!ready || busy} onClick={check}>
            {busy ? "Checking…" : "Check the plans and see the fee"}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <Panel
            title="3. What will be sent"
            description={`Layout Plan ${preview.layout.planNumber} · ${preview.layout.surveyTitle}`}
          >
            <ul className="divide-y divide-border">
              {preview.plans.map((plan) => (
                <li key={plan.planId} className="py-3 text-sm">
                  <p className="break-all font-mono font-semibold">
                    {plan.planNumber}
                  </p>
                  <p className="text-muted-foreground">
                    {plan.areaName} ·{" "}
                    {plan.areaSqm.toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })}{" "}
                    sqm · fee {naira(plan.fee.clearance + plan.fee.charting)} ·{" "}
                    {plan.corners.length} corners, {plan.newPillars} new
                  </p>
                  {plan.warnings.map((w) => (
                    <p key={w} className="text-amber-700 dark:text-amber-300">
                      {w}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-base font-semibold">
              To pay: {naira(preview.fees.total)}
            </p>
            <p className="text-sm text-muted-foreground">
              Clearance {naira(preview.fees.clearance)} + Charting{" "}
              {naira(preview.fees.charting)}. {preview.notice.chartingFee}
            </p>
          </Panel>

          <Panel
            title="4. Pay and attach the receipts"
            description={`Pay ${naira(preview.fees.total)} with the revenue code ${options?.revenueCode ?? ""}, then paste the LASG receipt link and the Remita receipt link. Each payment can be used once.`}
          >
            <div className="space-y-3">
              <input
                className={`${fieldClass} w-full`}
                aria-label="LASG receipt link"
                placeholder="LASG receipt link (https://printreceipt.ebs-rcm.com/…)"
                value={lasg}
                onChange={(e) => setLasg(e.target.value)}
              />
              <input
                className={`${fieldClass} w-full`}
                aria-label="Remita receipt link"
                placeholder="Remita receipt link"
                value={remita}
                onChange={(e) => setRemita(e.target.value)}
              />
            </div>
          </Panel>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || !lasg.trim() || !remita.trim()}
              onClick={submit}
            >
              {busy ? "Checking the payment…" : "Submit the application"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setPreview(undefined)}
            >
              Back
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
