"use client";

/** The officers' list of Clearance applications from Surfboard. */
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  applicationStage,
  type ApplicationPage,
  type ApplicationRow,
} from "@/ossg/domain/applicationViews";
import { approvalRolesOf } from "@/ossg/domain/surfboardClearance";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { naira } from "@/ossg/web/components/application/StageBadge";
import { useMe } from "@/ossg/web/session";
import { useDebouncedValue } from "@/ossg/web/useDebouncedValue";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { useViewMode } from "@/ossg/web/useViewMode";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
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
        title="Clearance applications"
        description="Applications sent by surveyors, oldest first."
        action={
          <Button asChild variant="outline">
            <Link href="/ossg/clearance-applications/map">Map viewer</Link>
          </Button>
        }
      />
      <Suspense>
        <List />
      </Suspense>
    </div>
  );
}

const detailsOf = (row: ApplicationRow) =>
  [
    row.surveyorName,
    row.surconNumber,
    `${row.plans} ${row.plans === 1 ? "plan" : "plans"}`,
    naira(row.total),
    new Date(row.date).toLocaleDateString(),
  ].join(" · ");

const stageOf = (row: ApplicationRow) =>
  applicationStage({
    status: row.status,
    approvals: [],
    chartingSkipped: false,
  });

function List() {
  const [params, setParams] = useUrlSearch();
  const page = Number(params.get("page")) || 1;
  const view = VIEWS.find((v) => v.id === params.get("view"))?.id ?? "waiting";
  const q = params.get("q") ?? "";
  const asked = useDebouncedValue(q.trim());
  const [mode, setMode] = useViewMode("clearance-applications", "applications");
  const [data, setData] = useState<ApplicationPage>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setData(undefined);
    const query = new URLSearchParams({ view, page: String(page) });
    if (asked) query.set("q", asked);
    ossgFetch<ApplicationPage>(`/surfboard-clearance?${query}`)
      .then((list) => {
        if (!current) return;
        setData(list);
        setError("");
      })
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [page, view, asked]);

  return (
    <div>
      <CollectionToolbar
        lead={
          <div role="tablist" className="flex flex-wrap gap-2">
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
        }
        search={{
          value: q,
          onChange: (value) => setParams({ q: value || null, page: null }),
          label: "Search applications",
          placeholder: "Search number, surveyor or plan",
        }}
        view={mode}
        onView={setMode}
      />
      {error && <Notice>{error}</Notice>}
      <Collection
        rows={data?.rows}
        view={mode}
        keyOf={(row) => row.id}
        empty={q ? "No application matches that." : "Nothing here."}
        renderRow={(row) => (
          <Link
            href={`/ossg/clearance-applications/${row.id}`}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 hover:bg-muted"
          >
            <span className="min-w-0">
              <span className="block break-all font-mono text-sm font-semibold">
                {row.number ?? row.planNumbers.join(", ")}
              </span>
              <span className="block break-words text-sm text-muted-foreground">
                {detailsOf(row)}
              </span>
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
              {stageOf(row).label}
            </span>
          </Link>
        )}
        renderCard={(row) => (
          <Link
            href={`/ossg/clearance-applications/${row.id}`}
            className="flex h-full flex-col gap-1.5 p-3 hover:bg-muted"
          >
            <span className="break-all font-mono text-sm font-semibold">
              {row.number ?? row.planNumbers.join(", ")}
            </span>
            <span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                {stageOf(row).label}
              </span>
            </span>
            <span className="block break-words text-sm text-muted-foreground">
              {detailsOf(row)}
            </span>
          </Link>
        )}
      />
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
