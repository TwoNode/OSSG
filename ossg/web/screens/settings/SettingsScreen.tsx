"use client";

import { useCallback, useEffect, useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice, PageHeading } from "@/ossg/web/components/ui";
import type { OssgSettingKey, SettingView } from "@/ossg/domain/settings";
import { CommentsEditor } from "./CommentsEditor";
import { FeeEditor } from "./FeeEditor";
import { NumberField } from "./NumberField";
import { PlanFormatEditor } from "./PlanFormatEditor";
import { SettingPanel } from "./SettingPanel";

type Data = { settings: SettingView[]; readiness: string[] };

const textarea =
  "mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm";

export default function SettingsScreen() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      ossgFetch<Data>("/settings")
        .then(setData)
        .catch((e) => setError(errorText(e))),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const row = <K extends OssgSettingKey>(key: K) =>
    data?.settings.find((s) => s.key === key) as unknown as SettingView<K>;
  const panel = <K extends OssgSettingKey>(key: K) => ({
    row: row(key),
    onSaved: load,
  });

  return (
    <div>
      <PageHeading
        title="Settings"
        description="Every change is recorded. Applications already made keep the values they were worked out with."
      />
      {error && <Notice>{error}</Notice>}
      {!data && !error && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {data && data.readiness.length > 0 && (
        <Notice tone="warning">
          <strong>Before real applications:</strong>
          <ul className="list-disc pl-5">
            {data.readiness.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Notice>
      )}

      {data && (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          <SettingPanel {...panel("clearance.fees")}>
            {(value, set) => <FeeEditor value={value} onChange={set} />}
          </SettingPanel>

          <SettingPanel
            {...panel("numbering.plan")}
            description="Parts are joined with “/”. The sample uses LA and OJD."
          >
            {(value, set) => (
              <div className="space-y-3">
                {(
                  [
                    ["clearancePlot", "Clearance: plot"],
                    ["clearanceApartment", "Clearance: apartment"],
                    ["regularization", "Regularization"],
                  ] as const
                ).map(([name, title]) => (
                  <PlanFormatEditor
                    key={name}
                    title={title}
                    value={value[name]}
                    onChange={(next) => set({ ...value, [name]: next })}
                  />
                ))}
              </div>
            )}
          </SettingPanel>

          <SettingPanel {...panel("clearance.revenueCode")}>
            {(value, set) => (
              <input
                className={`${fieldClass} w-full`}
                aria-label="Revenue code"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </SettingPanel>

          <SettingPanel
            {...panel("clearance.numberPrefix")}
            description="Followed by a random code."
          >
            {(value, set) => (
              <input
                className={`${fieldClass} w-full`}
                aria-label="Prefix"
                value={value}
                onChange={(e) => set(e.target.value.toUpperCase())}
              />
            )}
          </SettingPanel>

          <SettingPanel {...panel("numbering.pillar")}>
            {(value, set) => (
              <div className="space-y-3">
                {(["clearance", "regularization"] as const).map((name) => (
                  <div key={name} className="grid grid-cols-2 gap-2">
                    <label className="text-xs capitalize text-muted-foreground">
                      {name} prefix
                      <input
                        className={`${fieldClass} mt-1 w-full text-foreground`}
                        value={value[name].prefix}
                        onChange={(e) =>
                          set({
                            ...value,
                            [name]: {
                              ...value[name],
                              prefix: e.target.value.toUpperCase(),
                            },
                          })
                        }
                      />
                    </label>
                    <NumberField
                      label="Start at"
                      value={value[name].start}
                      onChange={(start) =>
                        set({ ...value, [name]: { ...value[name], start } })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </SettingPanel>

          <SettingPanel {...panel("matching.tolerance")}>
            {(value, set) => (
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Easting (m)"
                  step={0.01}
                  value={value.easting}
                  onChange={(easting) => set({ ...value, easting })}
                />
                <NumberField
                  label="Northing (m)"
                  step={0.01}
                  value={value.northing}
                  onChange={(northing) => set({ ...value, northing })}
                />
              </div>
            )}
          </SettingPanel>

          <SettingPanel
            {...panel("verification.tolerances")}
            description="How close the drawing must be to the coordinates."
          >
            {(value, set) => (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["anchor", "Reference point (m)", 0.01],
                    ["bearing", "Bearing (degrees)", 0.01],
                    ["distance", "Distance (m)", 0.01],
                    ["area", "Area (sqm)", 0.01],
                    ["pass", "Score needed (%)", 1],
                  ] as const
                ).map(([name, label, step]) => (
                  <NumberField
                    key={name}
                    label={label}
                    step={step}
                    value={value[name]}
                    onChange={(n) => set({ ...value, [name]: n })}
                  />
                ))}
              </div>
            )}
          </SettingPanel>

          <SettingPanel
            {...panel("comments.reusable")}
            description="Offered to officers when they return a plan."
          >
            {(value, set) => <CommentsEditor value={value} onChange={set} />}
          </SettingPanel>

          <SettingPanel
            {...panel("signing.placement")}
            description="The name, designation, state and date are written under the signature box. Leave room for four lines below it."
          >
            {(value, set) => (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["xPct", "QR from left %"],
                      ["yPct", "QR from top %"],
                      ["sizePt", "QR size (pt)"],
                    ] as const
                  ).map(([name, label]) => (
                    <NumberField
                      key={name}
                      label={label}
                      step={0.5}
                      value={value.qr[name]}
                      onChange={(n) =>
                        set({ ...value, qr: { ...value.qr, [name]: n } })
                      }
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ["x1", "Signature left %"],
                      ["x2", "Signature right %"],
                      ["y1", "Signature top %"],
                      ["y2", "Signature bottom %"],
                    ] as const
                  ).map(([name, label]) => (
                    <NumberField
                      key={name}
                      label={label}
                      step={0.5}
                      value={value.signature[name]}
                      onChange={(n) =>
                        set({
                          ...value,
                          signature: { ...value.signature, [name]: n },
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </SettingPanel>

          <SettingPanel
            {...panel("signing.requirePassword")}
            description="Off: the Surveyor General signs without typing a password. On: they type their password each time, as extra security."
          >
            {(value, set) => (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={value}
                  onChange={(e) => set(e.target.checked)}
                />
                Ask for the password when signing
              </label>
            )}
          </SettingPanel>

          <SettingPanel
            {...panel("verification.baseUrl")}
            confirmable
            description="Printed in QR codes. A change affects new documents only, so the old address must keep redirecting."
          >
            {(value, set) => (
              <input
                type="url"
                className={`${fieldClass} w-full`}
                aria-label="Address"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </SettingPanel>

          <SettingPanel {...panel("text.paymentNotice")}>
            {(value, set) => (
              <div className="space-y-3">
                {(
                  [
                    ["layoutLock", "Layout Plan warning"],
                    ["chartingFee", "Charting fee terms"],
                  ] as const
                ).map(([name, label]) => (
                  <label key={name} className="block text-sm">
                    {label}
                    <textarea
                      rows={3}
                      className={textarea}
                      value={value[name]}
                      onChange={(e) =>
                        set({ ...value, [name]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
            )}
          </SettingPanel>
        </div>
      )}
    </div>
  );
}
