"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import { mayClearDirectly, type ClearancePage } from "@/ossg/domain/clearance";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { useLiveList } from "@/ossg/web/useLiveList";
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

function List() {
  const [params, setParams] = useUrlSearch();
  const page = Number(params.get("page")) || 1;
  const { value: data, error } = useLiveList(
    () => ossgFetch<ClearancePage>(`/clearances?page=${page}`),
    `clearances:${page}`
  );

  return (
    <div>
      {error && <Notice>{error}</Notice>}
      <p className="mb-2 text-right text-xs text-muted-foreground">
        Updates by itself every few seconds.
      </p>
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "No direct Clearances yet." : "Loading…"}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {data.rows.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/ossg/clearance/${row.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 hover:bg-muted"
                >
                  <span className="min-w-0">
                    <span className="block break-all font-mono text-sm font-semibold">
                      {row.number ?? row.surconNumber}
                    </span>
                    <span className="block break-words text-sm text-muted-foreground">
                      {[
                        row.surveyorName,
                        row.number && row.surconNumber,
                        `${row.plans} ${row.plans === 1 ? "plan" : "plans"}`,
                        row.createdByName,
                        new Date(row.date).toLocaleDateString(),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      row.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {row.status === "APPROVED" ? "Approved" : "Draft"}
                  </span>
                </Link>
                {row.status === "APPROVED" && (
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
                )}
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
