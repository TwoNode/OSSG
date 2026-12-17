"use client";

/** The Super Admin's view of every direct Clearance, since none checks a payment. */
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import type { ClearanceReport } from "@/ossg/domain/clearance";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { sqm } from "@/ossg/web/components/clearance/PlanCard";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

const naira = (amount: number) => `₦${amount.toLocaleString()}`;

export default function ClearanceReportScreen() {
  const me = useMe();
  if (!me.isSuperAdmin) {
    return <Notice>Only the Super Admin can open this.</Notice>;
  }
  return (
    <div>
      <PageHeading
        title="Clearance report"
        description="Every direct Clearance. Compare each receipt with the fee the table gives."
      />
      <Suspense>
        <Rows />
      </Suspense>
    </div>
  );
}

function Rows() {
  const [params, setParams] = useUrlSearch();
  const page = Number(params.get("page")) || 1;
  const [data, setData] = useState<ClearanceReport>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    ossgFetch<ClearanceReport>(`/clearances/report?page=${page}`)
      .then((report) => current && setData(report))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [page]);

  async function receipt(clearanceId: string, fileId: string) {
    setError("");
    try {
      const { url } = await ossgFetch<{ url: string }>(
        `/clearances/${clearanceId}/files/${fileId}`
      );
      window.location.assign(url);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div>
      {error && <Notice>{error}</Notice>}
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "No direct Clearances yet." : "Loading…"}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {data.rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
              >
                <div className="min-w-0 flex-1 basis-64 text-sm">
                  <Link
                    href={`/ossg/clearance/${row.id}`}
                    className="break-all font-mono font-semibold underline"
                  >
                    {row.number}
                  </Link>
                  <p className="break-words text-muted-foreground">
                    {[
                      new Date(row.approvedAt).toLocaleDateString(),
                      row.officer,
                      row.surconNumber,
                      row.surveyorName,
                      `${row.plans} ${row.plans === 1 ? "plan" : "plans"}`,
                      sqm(row.areaSqm),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {row.linkedPlans === 0
                      ? "Not linked by the surveyor yet."
                      : `${row.linkedPlans} of ${row.plans} ${row.plans === 1 ? "plan" : "plans"} linked by the surveyor.`}
                  </p>
                  {row.allKnownPlans > 0 && (
                    <p className="mt-1 text-amber-800 dark:text-amber-300">
                      {row.allKnownPlans === 1
                        ? "1 plan had a number on every corner already."
                        : `${row.allKnownPlans} plans had a number on every corner already.`}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span>
                    <span className="block font-semibold">
                      {naira(row.clearanceFee + row.chartingFee)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {naira(row.clearanceFee)} + {naira(row.chartingFee)}
                    </span>
                  </span>
                  {row.receipt && (
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Receipt of ${row.number}`}
                      onClick={() => receipt(row.id, row.receipt!.id)}
                    >
                      Receipt
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {data && (
        <Pager
          page={page}
          total={data.total}
          pageSize={data.pageSize}
          onPage={(next) => setParams({ page: String(next) })}
        />
      )}
    </div>
  );
}
