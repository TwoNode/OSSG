"use client";

/** What the surveyor is handed: the numbers a direct Clearance gave. Printable. */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { ClearanceDetail } from "@/ossg/domain/clearance";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { ResultSheet } from "@/ossg/web/components/clearance/ResultSheet";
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
          Print
        </Button>
        <Button asChild variant="outline">
          <Link href={`/ossg/clearance/${data.id}`}>Back</Link>
        </Button>
      </div>
      <ResultSheet data={data} />
    </div>
  );
}
