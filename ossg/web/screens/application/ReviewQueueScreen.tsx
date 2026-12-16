"use client";

/** The officers' list of Clearance applications from Surfboard. */
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import {
  applicationStage,
  type ApplicationPage,
} from "@/ossg/domain/applicationViews";
import { approvalRolesOf } from "@/ossg/domain/surfboardClearance";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { naira } from "@/ossg/web/components/application/StageBadge";
import { useMe } from "@/ossg/web/session";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

const VIEWS = [
  { id: "waiting", label: "Waiting" },
  { id: "queried", label: "Queried" },
  { id: "approved", label: "Approved" },
  { id: "closed", label: "Closed" },
] as const;

export default function ReviewQueueScreen() {
  const me = useMe();
  if (!me.isSuperAdmin && approvalRolesOf(me.roles).length === 0) {
    return (
      <Notice>
        Only Clearance Charting and Clearance Officers can open this.
      </Notice>
    );
  }
  return (
    <div>
      <PageHeading
        title="Clearance from Surfboard"
        description="Applications surveyors sent through Surfboard, oldest first."
        action={
          <Button asChild variant="outline">
            <Link href="/ossg/surfboard-clearance/map">Map viewer</Link>
          </Button>
        }
      />
      <Suspense>
        <List />
      </Suspense>
    </div>
  );
}

function List() {
  const [params, setParams] = useUrlSearch();
  const page = Number(params.get("page")) || 1;
  const view = VIEWS.find((v) => v.id === params.get("view"))?.id ?? "waiting";
  const [data, setData] = useState<ApplicationPage>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setData(undefined);
    ossgFetch<ApplicationPage>(`/surfboard-clearance?view=${view}&page=${page}`)
      .then((list) => current && setData(list))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [page, view]);

  return (
    <div>
      <div role="tablist" className="mb-3 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Button
            key={v.id}
            role="tab"
            aria-selected={view === v.id}
            size="sm"
            variant={view === v.id ? "default" : "outline"}
            onClick={() => setParams({ view: v.id, page: "1" })}
          >
            {v.label}
          </Button>
        ))}
      </div>
      {error && <Notice>{error}</Notice>}
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "Nothing here." : "Loading…"}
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
                    href={`/ossg/surfboard-clearance/${row.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <span className="block break-all font-mono text-sm font-semibold">
                        {row.number ?? row.planNumbers.join(", ")}
                      </span>
                      <span className="block break-words text-sm text-muted-foreground">
                        {[
                          row.surveyorName,
                          row.surconNumber,
                          `${row.plans} ${row.plans === 1 ? "plan" : "plans"}`,
                          naira(row.total),
                          new Date(row.date).toLocaleDateString(),
                        ].join(" · ")}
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
          onPage={(next) => setParams({ view, page: String(next) })}
        />
      )}
    </div>
  );
}
