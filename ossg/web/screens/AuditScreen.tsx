"use client";

import { Suspense, useEffect, useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
import { useDebouncedValue } from "@/ossg/web/useDebouncedValue";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { useViewMode } from "@/ossg/web/useViewMode";

type Entry = {
  id: string;
  actorEmail: string;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
};

type AuditPage = {
  rows: Entry[];
  total: number;
  page: number;
  pageSize: number;
  /** Every kind of record the log holds, for the filter. */
  entities: string[];
};

const words = (action: string) =>
  action.charAt(0) + action.slice(1).toLowerCase().replace(/_/g, " ");

export default function AuditScreen() {
  return (
    <div>
      <PageHeading
        title="Audit log"
        description="Every change to officers, areas and settings, newest first."
      />
      <Suspense>
        <Log />
      </Suspense>
    </div>
  );
}

function Details({ row }: { row: Entry }) {
  return (
    <details>
      <summary className="cursor-pointer text-sm">
        <span className="font-medium">{words(row.action)}</span>
        {row.entity === "Setting" && ` · ${row.entityId}`}
        <span className="block break-all text-xs text-muted-foreground">
          {new Date(row.createdAt).toLocaleString()} · {row.actorEmail}
        </span>
      </summary>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        {(["before", "after"] as const).map((side) => (
          <div key={side} className="min-w-0">
            <p className="text-xs font-semibold capitalize">{side}</p>
            <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">
              {row[side] ? JSON.stringify(row[side], null, 2) : "—"}
            </pre>
          </div>
        ))}
      </div>
    </details>
  );
}

function Log() {
  const [params, setParams] = useUrlSearch();
  const page = Number(params.get("page")) || 1;
  const q = params.get("q") ?? "";
  const entity = params.get("entity") ?? "";
  const asked = useDebouncedValue(q.trim());
  const [view, setView] = useViewMode("audit", "entries");
  const [data, setData] = useState<AuditPage>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ page: String(page) });
    if (asked) query.set("q", asked);
    if (entity) query.set("entity", entity);
    ossgFetch<AuditPage>(`/audit?${query}`)
      .then((list) => {
        if (!current) return;
        setData(list);
        setError("");
      })
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [page, asked, entity]);

  return (
    <div>
      <CollectionToolbar
        search={{
          value: q,
          onChange: (value) => setParams({ q: value || null, page: null }),
          label: "Search the audit log",
          placeholder: "Search action, record or officer",
        }}
        filters={[
          {
            id: "entity",
            label: "Record",
            allLabel: "All records",
            value: entity,
            options: (data?.entities ?? (entity ? [entity] : [])).map((e) => ({
              value: e,
              label: e,
            })),
            onChange: (value) =>
              setParams({ entity: value || null, page: null }),
          },
        ]}
        view={view}
        onView={setView}
      />
      {error && <Notice>{error}</Notice>}
      <Collection
        rows={data?.rows}
        view={view}
        keyOf={(row) => row.id}
        empty={q || entity ? "No entry matches that." : "Nothing recorded yet."}
        renderRow={(row) => (
          <div className="px-3 py-2">
            <Details row={row} />
          </div>
        )}
        renderCard={(row) => (
          <div className="p-3">
            <Details row={row} />
          </div>
        )}
      />
      {data && (
        <Pager
          page={page}
          total={data.total}
          pageSize={data.pageSize}
          onPage={(next) => setParams({ page: next > 1 ? String(next) : null })}
        />
      )}
    </div>
  );
}
