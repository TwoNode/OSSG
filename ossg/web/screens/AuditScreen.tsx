"use client";

import { Card } from "@/ossg/host/web/ui";
import { useEffect, useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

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
};

const words = (action: string) =>
  action.charAt(0) + action.slice(1).toLowerCase().replace(/_/g, " ");

export default function AuditScreen() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditPage>();
  const [error, setError] = useState("");

  useEffect(() => {
    ossgFetch<AuditPage>(`/audit?page=${page}`)
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, [page]);

  return (
    <div>
      <PageHeading
        title="Audit log"
        description="Every change to officers, areas and settings, newest first."
      />
      {error && <Notice>{error}</Notice>}
      <Card>
        {!data?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "Nothing recorded yet." : "Loading…"}
          </p>
        ) : (
          <ul>
            {data.rows.map((row) => (
              <li
                key={row.id}
                className="border-b px-3 py-2 last:border-0 border-border"
              >
                <details>
                  <summary className="cursor-pointer text-sm">
                    <span className="font-medium">{words(row.action)}</span>
                    {row.entity === "Setting" && ` · ${row.entityId}`}
                    <span className="block text-xs text-muted-foreground">
                      {new Date(row.createdAt).toLocaleString()} ·{" "}
                      {row.actorEmail}
                    </span>
                  </summary>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    {(["before", "after"] as const).map((side) => (
                      <div key={side} className="min-w-0">
                        <p className="text-xs font-semibold capitalize">
                          {side}
                        </p>
                        <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">
                          {row[side] ? JSON.stringify(row[side], null, 2) : "—"}
                        </pre>
                      </div>
                    ))}
                  </div>
                </details>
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
          onPage={setPage}
        />
      )}
    </div>
  );
}
