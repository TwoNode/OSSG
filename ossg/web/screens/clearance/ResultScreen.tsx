"use client";

/**
 * What the surveyor is handed: the numbers a direct Clearance gave. Printable.
 * Opened with ?print=1 (the list's "Download result sheet"), it waits for the map
 * pictures to arrive and then opens the browser's print window, where "Save as PDF"
 * makes the file.
 */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { ClearanceDetail } from "@/ossg/domain/clearance";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { sheetFromClearance } from "@/ossg/domain/resultSheet";
import { ResultSheet } from "@/ossg/web/components/clearance/ResultSheet";
import { usePrintWhenReady } from "@/ossg/web/components/clearance/usePrintWhenReady";
import { Notice } from "@/ossg/web/components/ui";

export default function ResultScreen() {
  const { clearanceId } = useParams<{ clearanceId: string }>();
  const [data, setData] = useState<ClearanceDetail>();
  const [error, setError] = useState("");

  useEffect(() => {
    ossgFetch<ClearanceDetail>(`/clearances/${clearanceId}`)
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, [clearanceId]);

  const approved = data?.status === "APPROVED";
  usePrintWhenReady(approved);

  if (error) return <Notice>{error}</Notice>;
  if (!data) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }
  if (data.status !== "APPROVED") {
    return <Notice>This Clearance has not been approved yet.</Notice>;
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <Button type="button" onClick={() => window.print()}>
          Print or save as PDF
        </Button>
        <Button asChild variant="outline">
          <Link href={`/ossg/clearance/${data.id}`}>Back</Link>
        </Button>
      </div>
      <ResultSheet data={sheetFromClearance(data)} />
    </div>
  );
}
