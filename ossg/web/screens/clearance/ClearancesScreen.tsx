"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  mayClearDirectly,
  type ClearancePage,
  type ClearanceRow,
} from "@/ossg/domain/clearance";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { useDebouncedValue } from "@/ossg/web/useDebouncedValue";
import { useLiveList } from "@/ossg/web/useLiveList";
import { useViewMode } from "@/ossg/web/useViewMode";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

export default function ClearancesScreen() {
  const me = useMe();
  if (!mayClearDirectly(me)) {
    return (
      <Notice>
        Only a Clearance Officer with direct route switched on can open this.
      </Notice>
    );
  }
  return (
    <div>
      <PageHeading
        title="Direct Clearance"
        description="A Clearance you prepare and approve yourself, without a surveyor's application."
        action={
          <Button asChild>
            <Link href="/ossg/clearance/new">New Clearance</Link>
          </Button>
        }
      />
      <Suspense>
        <List />
      </Suspense>
    </div>
  );
}

const STATUSES = [
  { value: "APPROVED", label: "Approved" },
  { value: "DRAFT", label: "Draft" },
];

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        status === "APPROVED"
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          : "bg-muted text-muted-foreground"
      }`}
    >
      {status === "APPROVED" ? "Approved" : "Draft"}
    </span>
  );
}

function ResultSheetButton({ row }: { row: ClearanceRow }) {
  if (row.status !== "APPROVED") return null;
  return (
    <div className="flex flex-wrap gap-2 px-3 pb-3">
      {/* The sheet opens in its own tab and offers "Save as PDF". */}
      <Button asChild size="sm" variant="outline">
        <a
          href={`/ossg/clearance/${row.id}/result?print=1`}
          target="_blank"
          rel="noopener"
        >
          Download result sheet
        </a>
      </Button>
    </div>
  );
}

const details = (row: ClearanceRow) =>
  [
    row.surveyorName,
    row.number && row.surconNumber,
    `${row.plans} ${row.plans === 1 ? "plan" : "plans"}`,
    row.createdByName,
    new Date(row.date).toLocaleDateString(),
  ]
    .filter(Boolean)
    .join(" · ");

function List() {
  const [params, setParams] = useUrlSearch();
  const page = Number(params.get("page")) || 1;
  const q = params.get("q") ?? "";
  const status =
    STATUSES.find((s) => s.value === params.get("status"))?.value ?? "";
  const asked = useDebouncedValue(q.trim());
  const [view, setView] = useViewMode("clearance", "clearances");
  const { value: data, error } = useLiveList(() => {
    const query = new URLSearchParams({ page: String(page) });
    if (asked) query.set("q", asked);
    if (status) query.set("status", status);
    return ossgFetch<ClearancePage>(`/clearances?${query}`);
  }, `clearances:${page}:${asked}:${status}`);

  return (
    <div>
      <CollectionToolbar
        search={{
          value: q,
          onChange: (value) => setParams({ q: value || null, page: null }),
          label: "Search Clearances",
          placeholder: "Search number, surveyor or plan",
        }}
        filters={[
          {
            id: "status",
            label: "Status",
            allLabel: "All statuses",
            value: status,
            options: STATUSES,
            onChange: (value) =>
              setParams({ status: value || null, page: null }),
          },
        ]}
        view={view}
        onView={setView}
        summary="Updates by itself every few seconds."
      />
      {error && <Notice>{error}</Notice>}
      <Collection
        rows={data?.rows}
        view={view}
        keyOf={(row) => row.id}
        empty={
          q || status
            ? "No Clearance matches that."
            : "No direct Clearances yet."
        }
        renderRow={(row) => (
          <>
            <Link
              href={`/ossg/clearance/${row.id}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 hover:bg-muted"
            >
              <span className="min-w-0">
                <span className="block break-all font-mono text-sm font-semibold">
                  {row.number ?? row.surconNumber}
                </span>
                <span className="block break-words text-sm text-muted-foreground">
                  {details(row)}
                </span>
              </span>
              <StatusPill status={row.status} />
            </Link>
            <ResultSheetButton row={row} />
          </>
        )}
        renderCard={(row) => (
          <div className="flex h-full flex-col">
            <Link
              href={`/ossg/clearance/${row.id}`}
              className="flex flex-1 flex-col gap-1.5 p-3 hover:bg-muted"
            >
              <span className="break-all font-mono text-sm font-semibold">
                {row.number ?? row.surconNumber}
              </span>
              <span>
                <StatusPill status={row.status} />
              </span>
              <span className="block break-words text-sm text-muted-foreground">
                {details(row)}
              </span>
            </Link>
            <ResultSheetButton row={row} />
          </div>
        )}
      />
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
