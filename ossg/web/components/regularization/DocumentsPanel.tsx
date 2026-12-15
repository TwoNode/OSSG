"use client";

/** The plan\u2019s drawing files: upload, download, and the result of the check. */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { CaseDetail, VerificationView } from "@/ossg/domain/cases";
import {
  DOCUMENT_KINDS,
  DOCUMENT_RULES,
  type DocumentKind,
} from "@/ossg/domain/documents";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { uploadFile } from "@/ossg/web/uploadFile";
import { FileSlot } from "@/ossg/web/components/FileSlot";
import { Notice, Panel } from "@/ossg/web/components/ui";

const upload = (caseId: string, kind: DocumentKind, file: File) =>
  uploadFile(file, DOCUMENT_RULES[kind], {
    open: `/cases/${caseId}/upload`,
    finish: `/cases/${caseId}/documents`,
    fields: { kind },
  });

const RESULTS: Record<
  VerificationView["status"],
  { tone: "success" | "error" | "warning"; label: string }
> = {
  PASSED: { tone: "success", label: "The drawing passed the check." },
  FAILED: { tone: "error", label: "The drawing failed the check." },
  NEEDS_REVIEW: {
    tone: "warning",
    label: "The drawing needs to be checked by eye.",
  },
};

export function DocumentsPanel({
  plan,
  onChanged,
}: {
  plan: CaseDetail;
  onChanged: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const { verification } = plan;

  async function run(what: string, action: () => Promise<unknown>) {
    setBusy(what);
    setError("");
    try {
      await action();
      await onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }

  async function download(documentId: string) {
    setError("");
    try {
      const { url } = await ossgFetch<{ url: string }>(
        `/cases/${plan.id}/documents/${documentId}`
      );
      window.location.assign(url);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Panel title="Drawing files">
      {error && <Notice>{error}</Notice>}
      <div className="space-y-4">
        {DOCUMENT_KINDS.map((kind) => (
          <FileSlot
            key={kind}
            title={DOCUMENT_RULES[kind].label}
            rule={DOCUMENT_RULES[kind]}
            files={plan.documents.filter((d) => d.kind === kind)}
            onPick={
              plan.can.upload
                ? (file) => void run(kind, () => upload(plan.id, kind, file))
                : undefined
            }
            onDownload={download}
            disabled={!!busy}
            busy={busy === kind}
          />
        ))}

        {verification && (
          <div className="border-t border-border pt-3">
            {verification.current ? (
              <Notice tone={RESULTS[verification.status].tone}>
                <p className="font-semibold">
                  {RESULTS[verification.status].label}
                  {verification.score != null &&
                    ` Bearings and distances match ${verification.score}%.`}
                </p>
                {verification.problems.length > 0 && (
                  <ul className="mt-1 list-disc pl-5">
                    {verification.problems.map((p) => (
                      <li key={p} className="break-words">
                        {p}
                      </li>
                    ))}
                  </ul>
                )}
              </Notice>
            ) : (
              <Notice tone="warning">
                The plan changed after the drawing was checked.
              </Notice>
            )}
            {plan.can.upload && (
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() =>
                  run("check", () =>
                    ossgFetch(`/cases/${plan.id}/verify`, { method: "POST" })
                  )
                }
              >
                {busy === "check" ? "Checking…" : "Check again"}
              </Button>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
