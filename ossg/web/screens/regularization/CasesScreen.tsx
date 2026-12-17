"use client";

import { NAME_NOT_READ } from "@/ossg/domain/planName";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import {
  SERVICE_PATHS,
  type CasePage,
  type CaseService,
} from "@/ossg/domain/cases";
import type { OssgRoleName } from "@/ossg/domain/roles";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { StageBadge } from "@/ossg/web/components/regularization/StageBadge";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

const QUEUES = { waiting: "Waiting for me", all: "All plans" } as const;
type Queue = keyof typeof QUEUES;

const SERVICES: Record<
  CaseService,
  { title: string; description: string; first: OssgRoleName }
> = {
  REGULARIZATION: {
    title: "Regularization",
    description:
      "Plans from the Zonal Officer to the Surveyor General\u2019s signature.",
    first: "ZONAL_OFFICER",
  },
  REVOCATION: {
    title: "Revocation",
    description:
      "Plans from Revocation Officer 1 to the Surveyor General\u2019s signature.",
    first: "REVOCATION_OFFICER_1",
  },
};

/** The work queue and the list of one service\u2019s plans. */
export function Cases({ service }: { service: CaseService }) {
  const me = useMe();
  const { title, description, first } = SERVICES[service];
  const path = SERVICE_PATHS[service];
  return (
    <div>
      <PageHeading
        title={title}
        description={description}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`${path}/map`}>Map viewer</Link>
            </Button>
            {me.roles.includes(first) && (
              <Button asChild>
                <Link href={`${path}/new`}>New plan</Link>
              </Button>
            )}
          </div>
        }
      />
      <Suspense>
        <List service={service} />
      </Suspense>
    </div>
  );
}

export default function CasesScreen() {
  return <Cases service="REGULARIZATION" />;
}

function List({ service }: { service: CaseService }) {
  const [params, setParams] = useUrlSearch();
  const queue: Queue = params.get("queue") === "all" ? "all" : "waiting";
  const page = Number(params.get("page")) || 1;
  const [data, setData] = useState<{ queue: Queue; list: CasePage }>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    ossgFetch<CasePage>(`/cases?service=${service}&queue=${queue}&page=${page}`)
      .then((list) => current && setData({ queue, list }))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [service, queue, page]);

  const list = data?.queue === queue ? data.list : undefined;

  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg border border-border p-0.5">
        {(Object.keys(QUEUES) as Queue[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={queue === name}
            onClick={() =>
              setParams({
                queue: name === "waiting" ? null : name,
                page: null,
              })
            }
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${queue === name ? "bg-[#0F6B4F] text-white" : "text-muted-foreground hover:bg-muted"}`}
          >
            {QUEUES[name]}
          </button>
        ))}
      </div>
      {error && <Notice>{error}</Notice>}
      <Card>
        {!list?.rows.length ? (
          <p className="p-4 text-sm text-muted-foreground">
            {!list
              ? "Loading…"
              : queue === "waiting"
                ? "Nothing is waiting for you."
                : "No plans yet."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {list.rows.map((row) => (
              <li key={row.id}>
                <Link
                  href={`${SERVICE_PATHS[service]}/${row.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 hover:bg-muted"
                >
                  <span className="min-w-0">
                    <span className="block break-all font-mono text-sm font-semibold">
                      {row.planNumber ?? "No plan number"}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {row.nameOnPlan || NAME_NOT_READ} · {row.areaName} ·{" "}
                      {new Date(row.updatedAt).toLocaleDateString()}
                    </span>
                  </span>
                  <StageBadge stage={row.stage} returned={row.returned} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {list && (
        <Pager
          page={page}
          total={list.total}
          pageSize={list.pageSize}
          onPage={(next) => setParams({ page: String(next) })}
        />
      )}
    </div>
  );
}
