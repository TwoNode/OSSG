"use client";

/** One direct Clearance: built up as a draft, then read once approved. */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPES,
  SURCON_PATTERN,
  type ClearanceDetail,
  type ClearanceFileKind,
  type PropertyType,
} from "@/ossg/domain/clearance";
import { DOCUMENT_RULES, RECEIPT_RULE } from "@/ossg/domain/documents";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { uploadFile } from "@/ossg/web/uploadFile";
import { PlanCard } from "@/ossg/web/components/clearance/PlanCard";
import { SurveyorForm } from "@/ossg/web/components/clearance/SurveyorForm";
import { ConfirmButton } from "@/ossg/web/components/ConfirmButton";
import { FileSlot } from "@/ossg/web/components/FileSlot";
import { CoordinatesEditor } from "@/ossg/web/components/regularization/CoordinatesEditor";
import {
  fieldClass,
  Notice,
  PageHeading,
  Panel,
} from "@/ossg/web/components/ui";

const naira = (amount: number) => `₦${amount.toLocaleString()}`;

export default function ClearanceScreen() {
  const { clearanceId } = useParams<{ clearanceId: string }>();
  const router = useRouter();
  const [data, setData] = useState<ClearanceDetail>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [propertyType, setPropertyType] = useState<PropertyType>("PLOT");
  const base = `/clearances/${clearanceId}`;

  const load = useCallback(
    () => ossgFetch<ClearanceDetail>(base).then(setData),
    [base]
  );
  useEffect(() => void load().catch((e) => setError(errorText(e))), [load]);

  /** Does it, reloads, and shows what went wrong if it did. */
  async function run(what: string, action: () => Promise<unknown>) {
    setBusy(what);
    setError("");
    try {
      await action();
      await load();
    } catch (e) {
      await load().catch(() => undefined);
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }

  async function download(fileId: string) {
    setError("");
    try {
      const { url } = await ossgFetch<{ url: string }>(
        `${base}/files/${fileId}`
      );
      window.location.assign(url);
    } catch (e) {
      setError(errorText(e));
    }
  }

  const upload = (kind: ClearanceFileKind, file: File, planId?: string) =>
    run(`${planId ?? ""}:${kind}`, () =>
      uploadFile(
        file,
        kind === "RECEIPT" ? RECEIPT_RULE : DOCUMENT_RULES[kind],
        {
          open: `${base}/upload`,
          finish: `${base}/files`,
          fields: planId ? { kind, planId } : { kind },
        }
      )
    );

  if (!data) {
    return error ? (
      <Notice>{error}</Notice>
    ) : (
      <p className="text-sm text-muted-foreground">Loading…</p>
    );
  }

  const draft = data.status === "DRAFT";

  return (
    <div className="max-w-4xl">
      <PageHeading
        title={data.number ?? "Draft Clearance"}
        description={
          draft
            ? "Nothing is numbered until you approve."
            : `Approved by ${data.createdByName} on ${new Date(data.approvedAt!).toLocaleDateString()}.`
        }
        action={
          draft ? undefined : (
            <Button asChild>
              <Link href={`/ossg/clearance/${data.id}/result`}>
                Result sheet
              </Link>
            </Button>
          )
        }
      />
      {error && <Notice>{error}</Notice>}
      <div className="space-y-4">
        {data.fees && (
          <Panel
            title="Fee by the table"
            description="What the fee table gives for these areas. Nothing was charged here."
          >
            <p className="text-sm">
              Clearance {naira(data.fees.clearance)} · Charting{" "}
              {naira(data.fees.charting)} ·{" "}
              <span className="font-semibold">
                Total {naira(data.fees.clearance + data.fees.charting)}
              </span>
            </p>
          </Panel>
        )}

        <Panel title="The surveyor">
          {data.can.edit ? (
            <SurveyorForm
              key={data.id}
              initial={data}
              submitLabel="Save surveyor"
              onSubmit={async (details) => {
                await ossgFetch(base, { method: "PATCH", body: details });
                await load();
              }}
            />
          ) : (
            <>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {[
                  ["SURCON number", data.surconNumber],
                  ["Name", data.surveyorName],
                  ["Email", data.surveyorEmail],
                  ["Company", data.surveyorCompany],
                  ["Phone", data.surveyorPhone],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words font-medium">{value || "—"}</dd>
                  </div>
                ))}
              </dl>
              {data.can.correctSurcon && (
                <CorrectSurcon
                  now={data.surconNumber}
                  onSave={(surconNumber) =>
                    run("surcon", () =>
                      ossgFetch(`${base}/surcon`, {
                        method: "POST",
                        body: { surconNumber },
                      })
                    )
                  }
                />
              )}
            </>
          )}
        </Panel>

        <Panel title="Receipt">
          <FileSlot
            title="Payment receipt"
            rule={RECEIPT_RULE}
            files={data.receipts}
            onPick={
              data.can.edit ? (file) => void upload("RECEIPT", file) : undefined
            }
            onDownload={download}
            disabled={!!busy}
            busy={busy === ":RECEIPT"}
          />
        </Panel>

        {data.plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            status={data.status}
            canEdit={data.can.edit}
            busy={busy}
            onUpload={(kind, file) => void upload(kind, file, plan.id)}
            onDownload={download}
            onRemove={() =>
              void run("remove", () =>
                ossgFetch(`${base}/plans/${plan.id}`, { method: "DELETE" })
              )
            }
            onName={(nameOnPlan) =>
              void run("name", () =>
                ossgFetch(`${base}/plans/${plan.id}/name`, {
                  method: "PUT",
                  body: { nameOnPlan },
                })
              )
            }
            amend={
              data.can.amend
                ? {
                    asks: data.can.amend.asks,
                    version: data.version,
                    base,
                    resultHref: `/ossg/clearance/${data.id}/result`,
                    onSaved: load,
                  }
                : undefined
            }
          />
        ))}

        {data.can.edit && (
          <>
            <Panel title={`Add plan ${data.plans.length + 1}`}>
              <label className="mb-3 block text-sm font-medium">
                Property type
                <select
                  className={`${fieldClass} mt-1 block w-full max-w-xs`}
                  value={propertyType}
                  onChange={(e) =>
                    setPropertyType(e.target.value as PropertyType)
                  }
                >
                  {PROPERTY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {PROPERTY_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </label>
              <CoordinatesEditor
                // Emptied once the plan is in.
                key={data.plans.length}
                confirmLabel="Add this plan"
                previewPath="/clearances/preview"
                previewExtra={{ propertyType }}
                onConfirm={async (input) => {
                  await ossgFetch(`${base}/plans`, {
                    method: "POST",
                    body: { ...input, propertyType },
                  });
                  await load();
                }}
              />
            </Panel>

            <Panel
              title="Approve"
              description="Gives every pillar number, plan number and the Clearance Number. It cannot be undone."
            >
              {data.missing.length > 0 && (
                <ul className="mb-3 list-disc pl-5 text-sm text-muted-foreground">
                  {data.missing.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap items-start gap-3">
                <ConfirmButton
                  label="Approve and give numbers"
                  question="Approve this Clearance? The numbers are given for good."
                  confirmLabel="Yes, approve"
                  variant="default"
                  disabled={!!busy || data.missing.length > 0}
                  onConfirm={() =>
                    void run("approve", () =>
                      ossgFetch(`${base}/approve`, {
                        method: "POST",
                        body: { version: data.version },
                      })
                    )
                  }
                />
                <ConfirmButton
                  label="Discard draft"
                  question="Discard this draft and its files?"
                  confirmLabel="Yes, discard"
                  variant="ghost"
                  disabled={!!busy}
                  onConfirm={async () => {
                    setBusy("discard");
                    try {
                      await ossgFetch(base, { method: "DELETE" });
                      router.push("/ossg/clearance");
                    } catch (e) {
                      setError(errorText(e));
                      setBusy("");
                    }
                  }}
                />
              </div>
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}

function CorrectSurcon({
  now,
  onSave,
}: {
  now: string;
  onSave: (surconNumber: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(now);
  if (!open) {
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-3"
        onClick={() => {
          setValue(now);
          setOpen(true);
        }}
      >
        Correct SURCON number
      </Button>
    );
  }
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        onSave(value.trim());
      }}
    >
      <label className="block text-sm font-medium">
        Correct SURCON number
        <input
          className={`${fieldClass} mt-1 block`}
          maxLength={40}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <Button
        type="submit"
        disabled={!SURCON_PATTERN.test(value.trim()) || value.trim() === now}
      >
        Save
      </Button>
      <Button type="button" variant="outline" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
