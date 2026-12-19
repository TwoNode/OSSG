"use client";

import { Card } from "@/ossg/host/web/ui";
import { Suspense, useEffect, useState } from "react";
import { useUrlSearch } from "@/ossg/web/useUrlSearch";
import { useViewMode } from "@/ossg/web/useViewMode";
import { Collection } from "@/ossg/web/components/collection/Collection";
import { CollectionToolbar } from "@/ossg/web/components/collection/CollectionToolbar";
import { OSSG_SERIES, SERIES_LABELS } from "@/ossg/domain/numbering";
import type {
  PillarRow,
  PlanNumberRow,
  RegisterPage,
  RegisterSummary,
} from "@/ossg/domain/register";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { Notice, PageHeading, Pager } from "@/ossg/web/components/ui";

const TABS = { pillars: "Pillars", "plan-numbers": "Plan numbers" } as const;
type Tab = keyof typeof TABS;

const count = (n: number, one: string) =>
  `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;

export default function RegisterScreen() {
  const [summary, setSummary] = useState<RegisterSummary>();
  const [error, setError] = useState("");

  useEffect(() => {
    ossgFetch<RegisterSummary>("/register")
      .then(setSummary)
      .catch((e) => setError(errorText(e)));
  }, []);

  return (
    <div>
      <PageHeading
        title="Register"
        description="The pillar numbers and plan numbers this Office has given."
      />
      {error && <Notice>{error}</Notice>}
      {summary && summary.state === null && (
        <Notice tone="warning">
          Numbering starts once the Super Admin has loaded the areas.
        </Notice>
      )}
      {summary && summary.state && (
        <>
          <ul className="mb-4 grid gap-3 sm:grid-cols-3">
            {summary.series.map((s) => (
              <li key={s.series}>
                <Card className="h-full p-4">
                  <p className="text-sm text-muted-foreground">
                    Next {SERIES_LABELS[s.series]} pillar
                  </p>
                  <p className="mt-1 break-all font-mono text-xl font-bold">
                    {s.next}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {s.issued.toLocaleString()} issued
                    {s.waiting > 0 &&
                      ` · ${s.waiting.toLocaleString()} freed, used first`}
                  </p>
                </Card>
              </li>
            ))}
            <li>
              <Card className="h-full p-4">
                <p className="text-sm text-muted-foreground">Plan numbers</p>
                <p className="mt-1 text-xl font-bold">
                  {summary.planNumbers.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  issued in {summary.state}
                </p>
              </Card>
            </li>
          </ul>

          {summary.close.length > 0 && (
            <Notice tone="warning">
              <p className="font-semibold">
                Pillars within the matching tolerance of each other (
                {summary.tolerance.easting} m east, {summary.tolerance.northing}{" "}
                m north)
              </p>
              <p className="mt-1">
                A new corner beside them will need an officer to pick one:{" "}
                {summary.close
                  .map((p) => `${p.first} and ${p.second}`)
                  .join("; ")}
                .
              </p>
            </Notice>
          )}
        </>
      )}
      <Suspense>
        <Lists />
      </Suspense>
    </div>
  );
}

function Lists() {
  const [params, setParams] = useUrlSearch();
  const tab: Tab =
    params.get("tab") === "plan-numbers" ? "plan-numbers" : "pillars";
  const q = params.get("q") ?? "";
  const series = OSSG_SERIES.find((s) => s === params.get("series")) ?? "";
  const page = Number(params.get("page")) || 1;
  // Each of the two tables remembers its own view.
  const [view, setView] = useViewMode("register", tab);
  const [data, setData] = useState<{
    tab: Tab;
    list: RegisterPage<PillarRow | PlanNumberRow>;
  }>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ page: String(page) });
    if (q.trim()) query.set("q", q.trim());
    if (series && tab === "pillars") query.set("series", series);
    // Wait for a pause in typing, and drop an answer to an older search.
    const timer = setTimeout(() => {
      ossgFetch<RegisterPage<PillarRow | PlanNumberRow>>(
        `/register/${tab}?${query}`
      )
        .then((list) => {
          if (!current) return;
          setData({ tab, list });
          setError("");
        })
        .catch((e) => current && setError(errorText(e)));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [tab, q, series, page]);

  const list = data?.tab === tab ? data.list : undefined;

  const detail = (row: PillarRow | PlanNumberRow) =>
    "label" in row
      ? `E ${row.easting.toFixed(3)} · N ${row.northing.toFixed(3)} · ${row.crs} · ${row.free ? "freed" : count(row.plans, "plan")}`
      : `${SERIES_LABELS[row.series]} · ${new Date(row.createdAt).toLocaleDateString()}`;
  const numberOf = (row: PillarRow | PlanNumberRow) =>
    "label" in row ? row.label : row.number;

  return (
    <div>
      <CollectionToolbar
        lead={
          <div className="flex rounded-lg border p-0.5 border-border">
            {(Object.keys(TABS) as Tab[]).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() =>
                  setParams({
                    tab: name === "pillars" ? null : name,
                    page: null,
                  })
                }
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === name ? "bg-[#0F6B4F] text-white" : "text-muted-foreground hover:bg-muted"}`}
              >
                {TABS[name]}
              </button>
            ))}
          </div>
        }
        search={{
          value: q,
          onChange: (value) => setParams({ q: value, page: null }),
          label: "Search by number",
          placeholder: "Search by number",
        }}
        filters={
          tab === "pillars"
            ? [
                {
                  id: "series",
                  label: "Series",
                  allLabel: "Both series",
                  value: series,
                  options: OSSG_SERIES.map((name) => ({
                    value: name,
                    label: SERIES_LABELS[name],
                  })),
                  onChange: (value) =>
                    setParams({ series: value || null, page: null }),
                },
              ]
            : []
        }
        view={view}
        onView={setView}
      />

      {error && <Notice>{error}</Notice>}
      <Collection
        rows={list?.rows}
        view={view}
        keyOf={(row) => row.id}
        empty={
          q || series
            ? "Nothing matches that search."
            : "No numbers have been given yet. They are created when plans are approved."
        }
        renderRow={(row) => (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2">
            <span className="min-w-0 break-all font-mono text-sm font-semibold">
              {numberOf(row)}
            </span>
            <span className="text-xs text-muted-foreground">{detail(row)}</span>
          </div>
        )}
        renderCard={(row) => (
          <div className="flex h-full flex-col gap-1 p-3">
            <span className="break-all font-mono text-sm font-semibold">
              {numberOf(row)}
            </span>
            <span className="text-xs text-muted-foreground">{detail(row)}</span>
          </div>
        )}
      />
      {list && (
        <Pager
          page={page}
          total={list.total}
          pageSize={list.pageSize}
          onPage={(next) => setParams({ page: next > 1 ? String(next) : null })}
        />
      )}
    </div>
  );
}
