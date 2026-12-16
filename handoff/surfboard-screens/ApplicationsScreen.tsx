"use client";

/** The surveyor's own applications. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import {
  applicationStage,
  type ApplicationPage,
} from "@/ossg/domain/applicationViews";
import { errorText, surveyorFetch } from "@/ossg/web/apiClient";
import { naira } from "@/ossg/web/components/application/StageBadge";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

export default function ApplicationsScreen() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ApplicationPage>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    surveyorFetch<ApplicationPage>(`?page=${page}`)
      .then((list) => current && setData(list))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [page]);

  return (
    <div className="mx-auto max-w-3xl p-4">
      <PageHeading
        title="Clearance applications"
        description="Plans sent to the Office of the Surveyor-General for Clearance."
        action={
          <Button asChild>
            <Link href="/surfboard/dashboard/clearance/new">Apply</Link>
          </Button>
        }
      />
      {error && <Notice>{error}</Notice>}
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "You have not applied yet." : "Loading…"}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {data.rows.map((row) => {
              const stage = applicationStage({
                status: row.status,
                approvals: [],
                chartingSkipped: false,
              });
              return (
                <li key={row.id}>
                  <Link
                    href={`/surfboard/dashboard/clearance/${row.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <span className="block break-all font-mono text-sm font-semibold">
                        {row.number ?? row.planNumbers.join(", ")}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {row.plans} {row.plans === 1 ? "plan" : "plans"} ·{" "}
                        {naira(row.total)} ·{" "}
                        {new Date(row.date).toLocaleDateString()}
                      </span>
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      {stage.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {data && (
        <Pager
          page={page}
          total={data.total}
          pageSize={data.pageSize}
          onPage={setPage}
        />
      )}
    </div>
  );
}
