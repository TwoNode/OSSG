"use client";

import { NAME_NOT_READ } from "@/ossg/domain/planName";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  FLOWS,
  SERVICE_PATHS,
  STAGE_LABELS,
  type CaseListRow,
  type CasePage,
  type CaseService,
} from "@/ossg/domain/cases";
import type { OssgRoleName } from "@/ossg/domain/roles";
import { ossgFetch } from "@/ossg/web/apiClient";
import { useMe } from "@/ossg/web/session";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import {
  checkLabel,
  PlanRowActions,
  type RowOutcome,
} from "@/ossg/web/components/regularization/PlanRowActions";
import { StageBadge } from "@/ossg/web/components/regularization/StageBadge";
import { useDebouncedValue } from "@/ossg/web/useDebouncedValue";
import { useLiveList } from "@/ossg/web/useLiveList";
import { useViewMode } from "@/ossg/web/useViewMode";
import { CaseView } from "@/ossg/web/screens/regularization/CaseScreen";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
import { waitingMayHaveChanged } from "@/ossg/web/waiting";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

const CHECK_TONES = {
  success: "text-emerald-700 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  error: "text-red-700 dark:text-red-400",
  muted: "text-muted-foreground",
} as const;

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
  const q = params.get("q") ?? "";
  const stage = FLOWS[service].find((s) => s === params.get("stage")) ?? "";
  const asked = useDebouncedValue(q.trim());
  const [view, setView] = useViewMode(service.toLowerCase(), "plans");
  const [outcome, setOutcome] = useState<RowOutcome>({});

  const {
    value: list,
    error,
    refresh,
  } = useLiveList(() => {
    const query = new URLSearchParams({
      service,
      queue,
      page: String(page),
    });
    if (asked) query.set("q", asked);
    if (stage) query.set("stage", stage);
    return ossgFetch<CasePage>(`/cases?${query}`);
  }, `${service}:${queue}:${page}:${asked}:${stage}`);

  // The sidebar's counts follow whatever the list shows.
  const shown = list?.rows.map((r) => `${r.id}:${r.stage}:${r.version}`).join();
  useEffect(() => {
    if (shown !== undefined) waitingMayHaveChanged();
  }, [shown]);

  const changed = async () => {
    await refresh();
    waitingMayHaveChanged();
  };

  const href = (row: CaseListRow) => `${SERVICE_PATHS[service]}/${row.id}`;
  const actions = (row: CaseListRow) => (
    <PlanRowActions
      row={row}
      service={service}
      onOutcome={setOutcome}
      onChanged={changed}
    />
  );

  return (
    <div>
      <CollectionToolbar
        lead={
          <div className="inline-flex rounded-lg border border-border p-0.5">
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
        }
        search={{
          value: q,
          onChange: (value) => setParams({ q: value || null, page: null }),
          label: "Search plans",
          placeholder: "Search number, name or area",
        }}
        filters={[
          {
            id: "stage",
            label: "Stage",
            allLabel: "All stages",
            value: stage,
            options: FLOWS[service].map((s) => ({
              value: s,
              label: STAGE_LABELS[s],
            })),
            onChange: (value) =>
              setParams({ stage: value || null, page: null }),
          },
        ]}
        // "Waiting for me" is always the full plan on a card; only "All plans" has a list and a grid.
        view={queue === "all" ? view : undefined}
        onView={queue === "all" ? setView : undefined}
        summary="Updates by itself every few seconds."
      />
      {error && <Notice>{error}</Notice>}
      <div aria-live="polite">
        {outcome.error && <Notice>{outcome.error}</Notice>}
        {outcome.done && <Notice tone="success">{outcome.done}</Notice>}
      </div>
      {queue === "waiting" ? (
        <WaitingCards
          rows={list?.rows}
          empty={
            q || stage ? "No plan matches that." : "Nothing is waiting for you."
          }
          onChanged={() => void changed()}
        />
      ) : (
        <Collection
          rows={list?.rows}
          view={view}
          keyOf={(row) => row.id}
          empty={q || stage ? "No plan matches that." : "No plans yet."}
          renderRow={(row) => {
            const check = checkLabel(row);
            return (
              <>
                <Link
                  href={href(row)}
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
                    <span
                      className={`block text-xs ${CHECK_TONES[check.tone]}`}
                    >
                      {check.text}
                    </span>
                  </span>
                  <StageBadge stage={row.stage} returned={row.returned} />
                </Link>
                {actions(row)}
              </>
            );
          }}
          renderCard={(row) => {
            const check = checkLabel(row);
            return (
              <div className="flex h-full flex-col">
                <Link
                  href={href(row)}
                  className="flex flex-1 flex-col gap-1.5 p-3 hover:bg-muted"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-all font-mono text-sm font-semibold">
                      {row.planNumber ?? "No plan number"}
                    </span>
                  </span>
                  <span>
                    <StageBadge stage={row.stage} returned={row.returned} />
                  </span>
                  <span className="block break-words text-sm">
                    {row.nameOnPlan || NAME_NOT_READ}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {row.areaName} ·{" "}
                    {new Date(row.updatedAt).toLocaleDateString()}
                  </span>
                  <span className={`block text-xs ${CHECK_TONES[check.tone]}`}>
                    {check.text}
                  </span>
                </Link>
                {actions(row)}
              </div>
            );
          }}
        />
      )}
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

/**
 * "Waiting for me": each plan is shown whole, as its own page shows it (the
 * parcel, the drawing files with View PDF, the check, and the buttons that move
 * it on), so an officer can work down the queue without opening each one. A card
 * is drawn again when the plan's version changes.
 */
function WaitingCards({
  rows,
  empty,
  onChanged,
}: {
  rows: CaseListRow[] | undefined;
  empty: string;
  onChanged: () => void;
}) {
  if (!rows) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <div className="space-y-6">
      {rows.map((row) => (
        <section
          key={`${row.id}:${row.version}`}
          aria-label={row.planNumber ?? "Plan"}
          className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
        >
          <CaseView caseId={row.id} embedded onChanged={onChanged} />
        </section>
      ))}
    </div>
  );
}
