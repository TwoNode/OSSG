"use client";

/** The plan\u2019s drawing files: upload, download, and the result of the check. */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { CaseDetail } from "@/ossg/domain/cases";
import {
  DOCUMENT_KINDS,
  DOCUMENT_RULES,
  type DocumentKind,
} from "@/ossg/domain/documents";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { uploadFile } from "@/ossg/web/uploadFile";
import { FileSlot } from "@/ossg/web/components/FileSlot";
import {
  PdfViewerDialog,
  type PdfView,
} from "@/ossg/web/components/PdfViewerDialog";
import { Notice, Panel } from "@/ossg/web/components/ui";
import { VerificationResult } from "@/ossg/web/components/regularization/VerificationResult";

const upload = (caseId: string, kind: DocumentKind, file: File) =>
  uploadFile(file, DOCUMENT_RULES[kind], {
    open: `/cases/${caseId}/upload`,
    finish: `/cases/${caseId}/documents`,
    fields: { kind },
  });

export function DocumentsPanel({
  plan,
  onChanged,
}: {
  plan: CaseDetail;
  onChanged: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<PdfView | null>(null);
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

  /** The drawing opens on this page, whole page in the frame, with a Download button. */
  async function view(documentId: string, fileName: string) {
    setError("");
    try {
      const { url } = await ossgFetch<{ url: string }>(
        `/cases/${plan.id}/documents/${documentId}?view=1`
      );
      setViewing({
        title: fileName,
        src: url,
        onDownload: () => void download(documentId),
      });
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Panel title="Drawing files">
      {viewing && (
        <PdfViewerDialog view={viewing} onClose={() => setViewing(null)} />
      )}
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
            onView={kind === "PDF" ? view : undefined}
            disabled={!!busy}
            busy={busy === kind}
          />
        ))}

        {verification && (
          <div className="border-t border-border pt-3">
            <VerificationResult result={verification} />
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
