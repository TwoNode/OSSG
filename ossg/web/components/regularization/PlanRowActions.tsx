"use client";

/**
 * The buttons on one row of a plans list, so an officer can read the drawing,
 * fetch the files, see the plan on the map, read the check, and (on their own
 * queue) send the plan on, without opening it.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  SERVICE_PATHS,
  type CaseDetail,
  type CaseListRow,
  type CaseSent,
  type CaseService,
} from "@/ossg/domain/cases";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { ConfirmButton } from "@/ossg/web/components/ConfirmButton";
import {
  PdfViewerDialog,
  type PdfView,
} from "@/ossg/web/components/PdfViewerDialog";
import { Notice } from "@/ossg/web/components/ui";
import { sentText } from "@/ossg/web/components/regularization/sendText";
import { VerificationResult } from "@/ossg/web/components/regularization/VerificationResult";

const TARGETS: Record<string, string> = {
  ZSO: "the Zonal Survey Officer",
  EXAMINATION: "the Examination Officer",
  REVOCATION_2: "Revocation Officer 2",
  DIRECTOR_CADASTRAL: "the Director Cadastral",
  SURVEYOR_GENERAL: "the Surveyor General",
};

export type RowOutcome = { done?: string; error?: string };

/** A short line on a row for the drawing's last check. */
export function checkLabel(row: CaseListRow) {
  const check = row.verification;
  if (!check) return { text: "Drawing not checked", tone: "muted" as const };
  const text = {
    PASSED: "Drawing passed",
    FAILED: "Drawing failed",
    NEEDS_REVIEW: "Drawing needs a look",
  }[check.status];
  const tone = {
    PASSED: "success",
    FAILED: "error",
    NEEDS_REVIEW: "warning",
  }[check.status] as "success" | "error" | "warning";
  return {
    text:
      (check.score != null ? `${text} ${Math.round(check.score)}%` : text) +
      (check.current ? "" : " (out of date)"),
    tone,
  };
}

export function PlanRowActions({
  row,
  service,
  onOutcome,
  onChanged,
}: {
  row: CaseListRow;
  service: CaseService;
  /** Says what happened in one line, above the list. */
  onOutcome: (outcome: RowOutcome) => void;
  /** Loads the list again: the plan has moved on. */
  onChanged: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState("");
  const [showing, setShowing] = useState(false);
  const [viewing, setViewing] = useState<PdfView | null>(null);
  const [detail, setDetail] = useState<CaseDetail>();
  const [detailError, setDetailError] = useState("");

  // The check is read in full when asked for, and again when the list says the plan changed.
  const stamp = `${row.version}:${row.verification?.status}:${row.verification?.score}:${row.verification?.current}`;
  useEffect(() => {
    if (!showing) return;
    let current = true;
    ossgFetch<CaseDetail>(`/cases/${row.id}`)
      .then((found) => current && (setDetail(found), setDetailError("")))
      .catch((e) => current && setDetailError(errorText(e)));
    return () => {
      current = false;
    };
  }, [showing, row.id, stamp]);

  async function link(path: string) {
    const { url } = await ossgFetch<{ url: string }>(path);
    return url;
  }

  async function run(what: string, action: () => Promise<void>) {
    setBusy(what);
    try {
      await action();
    } catch (e) {
      onOutcome({ error: errorText(e) });
    } finally {
      setBusy("");
    }
  }

  /** Opens the drawing on this page, fitted to the frame, with a Download button. */
  const viewPdf = () =>
    run("pdf", async () => {
      const src = await link(`/cases/${row.id}/documents/${row.pdfId}?view=1`);
      setViewing({
        title: `${row.planNumber ?? "Plan"} drawing`,
        src,
        onDownload: () =>
          void link(`/cases/${row.id}/documents/${row.pdfId}`)
            .then((url) => window.location.assign(url))
            .catch((e) => onOutcome({ error: errorText(e) })),
      });
    });

  const save = (what: string, path: string) =>
    run(what, async () => window.location.assign(await link(path)));

  const sendOn = () =>
    run("send", async () => {
      const action = row.can.approve ? "approve" : "submit";
      const result = await ossgFetch<CaseSent>(`/cases/${row.id}/${action}`, {
        method: "POST",
        body: { version: row.version },
      });
      onOutcome(
        result.sent
          ? {
              done: `${row.planNumber ?? "The plan"}: ${sentText(row.next!, result.nobodyAssigned)}`,
            }
          : {
              error: `${row.planNumber ?? "The plan"} was not sent: the drawing failed the check.`,
            }
      );
      await onChanged();
    });

  const disabled = !!busy;
  const target = row.next ? (TARGETS[row.next] ?? "the next stage") : "";

  return (
    <div className="px-3 pb-3">
      {viewing && (
        <PdfViewerDialog view={viewing} onClose={() => setViewing(null)} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || !row.pdfId}
          onClick={viewPdf}
        >
          {busy === "pdf" ? "Opening…" : row.pdfId ? "View PDF" : "No PDF yet"}
        </Button>
        {row.cadId ? (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() =>
              save("cad", `/cases/${row.id}/documents/${row.cadId}`)
            }
          >
            {busy === "cad" ? "Preparing…" : "Download CAD"}
          </Button>
        ) : (
          (row.can.submit || row.can.approve) && (
            <Button size="sm" variant="outline" disabled>
              No CAD yet
            </Button>
          )
        )}
        {row.signedCopy && (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => save("signed", `/cases/${row.id}/signed`)}
          >
            {busy === "signed" ? "Preparing…" : "Download signed copy"}
          </Button>
        )}
        <Button asChild size="sm" variant="outline">
          <Link href={`${SERVICE_PATHS[service]}/map?plan=${row.id}`}>
            View on map
          </Link>
        </Button>
        <Button
          size="sm"
          variant="outline"
          aria-expanded={showing}
          disabled={!row.verification}
          onClick={() => setShowing((now) => !now)}
        >
          {showing ? "Hide check" : "View check"}
        </Button>
        {(row.can.submit || row.can.approve) && (
          <ConfirmButton
            label={row.can.approve ? "Approve and send on" : "Check and send"}
            question={`Send ${row.planNumber ?? "this plan"} to ${target}?`}
            confirmLabel={
              row.can.approve ? "Approve and send" : "Check and send"
            }
            variant="default"
            disabled={disabled}
            onConfirm={() => void sendOn()}
          />
        )}
      </div>
      {showing && (
        <div className="mt-3">
          {detailError && <Notice>{detailError}</Notice>}
          {detail?.verification ? (
            <VerificationResult result={detail.verification} />
          ) : (
            !detailError && (
              <p className="text-sm text-muted-foreground">Loading…</p>
            )
          )}
        </div>
      )}
    </div>
  );
}
