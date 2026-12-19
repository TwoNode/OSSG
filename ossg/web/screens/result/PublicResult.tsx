"use client";

/** The Result sheet a surveyor opens from the link in their email. No sign-in; the link is the key. */
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { ResultSheetData } from "@/ossg/domain/resultSheet";
import { ossgFetch } from "@/ossg/web/apiClient";
import { ResultSheet } from "@/ossg/web/components/clearance/ResultSheet";
import { usePrintWhenReady } from "@/ossg/web/components/clearance/usePrintWhenReady";
import { Notice } from "@/ossg/web/components/ui";

export function PublicResult() {
  const { clearanceId } = useParams<{ clearanceId: string }>();
  const [data, setData] = useState<ResultSheetData>();
  const [error, setError] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(location.search).get("t") ?? "";
    ossgFetch<ResultSheetData>(
      `/result/${encodeURIComponent(clearanceId)}?t=${encodeURIComponent(token)}`
    )
      .then(setData)
      .catch(() =>
        setError(
          "This link does not open a Result sheet. Use the link in the email from the Office, or ask the Office to send it again."
        )
      );
  }, [clearanceId]);

  usePrintWhenReady(!!data);

  return (
    <div className="mx-auto max-w-3xl p-4 text-foreground">
      {error ? (
        <Notice>{error}</Notice>
      ) : !data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2 print:hidden">
            <Button type="button" onClick={() => window.print()}>
              Print or save as PDF
            </Button>
          </div>
          <ResultSheet data={data} />
        </>
      )}
    </div>
  );
}
