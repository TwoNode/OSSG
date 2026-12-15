"use client";

/** The surveyor a direct Clearance is for. Only the SURCON number is required. */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { SurveyorDetails, SurveyorFound } from "@/ossg/domain/clearance";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice } from "@/ossg/web/components/ui";

const OPTIONAL = [
  ["surveyorName", "Name"],
  ["surveyorEmail", "Email"],
  ["surveyorCompany", "Company"],
  ["surveyorPhone", "Phone"],
] as const;

export function SurveyorForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: SurveyorDetails;
  submitLabel: string;
  onSubmit: (details: SurveyorDetails) => Promise<void>;
}) {
  const [details, setDetails] = useState<Record<string, string>>(() => ({
    surconNumber: initial?.surconNumber ?? "",
    ...Object.fromEntries(OPTIONAL.map(([k]) => [k, initial?.[k] ?? ""])),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const find = () =>
    run(async () => {
      const found = await ossgFetch<SurveyorFound | null>(
        "/clearances/surveyor",
        { method: "POST", body: { surconNumber: details.surconNumber } }
      );
      if (!found) {
        setNote("Nothing to fill in. Type what you have.");
        return;
      }
      setDetails((now) => ({
        ...now,
        surveyorName: found.name ?? now.surveyorName,
        surveyorEmail: found.email ?? now.surveyorEmail,
        surveyorCompany: found.company ?? now.surveyorCompany,
        surveyorPhone: found.phone ?? now.surveyorPhone,
      }));
      setNote("Details filled in. Check them.");
    });

  const field = (key: string, label: string, max: number) => (
    <label key={key} className="block min-w-0 text-sm font-medium">
      {label}
      <input
        className={`${fieldClass} mt-1 block w-full`}
        maxLength={max}
        value={details[key]}
        onChange={(e) => {
          setDetails({ ...details, [key]: e.target.value });
          setNote("");
        }}
      />
    </label>
  );

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => onSubmit(details as unknown as SurveyorDetails));
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 max-w-xs flex-1">
          {field("surconNumber", "SURCON number", 40)}
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy || details.surconNumber.trim().length < 2}
          onClick={find}
        >
          Fill in details
        </Button>
      </div>
      {note && (
        <p role="status" className="text-sm text-muted-foreground">
          {note}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {OPTIONAL.map(([key, label]) =>
          field(key, `${label} (optional)`, key === "surveyorPhone" ? 40 : 200)
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" disabled={busy || !details.surconNumber.trim()}>
        {submitLabel}
      </Button>
    </form>
  );
}
