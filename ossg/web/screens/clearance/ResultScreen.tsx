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
import { ResultSheet } from "@/ossg/web/components/clearance/ResultSheet";
import { Notice } from "@/ossg/web/components/ui";

/** Resolves once the imagery tiles have stopped arriving, or after a few seconds. */
function imageryArrived() {
  const tiles = () =>
    performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("mt1.google.com")).length;
  return new Promise<void>((done) => {
    const started = Date.now();
    let last = -1;
    let steady = 0;
    const timer = setInterval(() => {
      const now = tiles();
      steady = now === last && now > 0 ? steady + 1 : 0;
      last = now;
      if (steady >= 3 || Date.now() - started > 8000) {
        clearInterval(timer);
        done();
      }
    }, 300);
  });
}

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
  useEffect(() => {
    if (
      !approved ||
      new URLSearchParams(location.search).get("print") !== "1"
    ) {
      return;
    }
    let current = true;
    void imageryArrived().then(() => current && window.print());
    return () => {
      current = false;
    };
  }, [approved]);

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
      <ResultSheet data={data} />
    </div>
  );
}
