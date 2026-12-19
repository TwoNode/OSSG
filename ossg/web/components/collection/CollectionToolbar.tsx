"use client";

import type React from "react";
import { X } from "lucide-react";
import { fieldClass } from "@/ossg/web/components/ui";
import { ViewToggle } from "@/ossg/web/components/collection/ViewToggle";
import type { ViewMode } from "@/ossg/web/viewMode";

export type FilterSpec = {
  id: string;
  /** What the filter is on: "Stage", "Role". */
  label: string;
  /** What the first choice says: "All stages". */
  allLabel: string;
  /** "" while the filter is off. */
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

export type SearchSpec = {
  value: string;
  onChange: (value: string) => void;
  /** For screen readers, and the name of the chip. */
  label: string;
  placeholder: string;
};

/**
 * The bar above every list: search, filters, the list/grid switch, and under it
 * what is switched on, each with a button to take it off, and "Clear all". Which
 * rows match is the screen's business; this only shows and changes the choices.
 */
export function CollectionToolbar({
  lead,
  search,
  filters = [],
  view,
  onView,
  summary,
}: {
  /** Tabs or buttons that come before the search, such as "Waiting for me". */
  lead?: React.ReactNode;
  search?: SearchSpec;
  filters?: FilterSpec[];
  /** Left out where the page always shows one layout (the "Waiting for me" cards). */
  view?: ViewMode;
  onView?: (mode: ViewMode) => void;
  /** "134 plans" */
  summary?: string;
}) {
  const active = filters.filter((f) => f.value !== "");
  const searching = !!search?.value.trim();
  const clearAll = () => {
    search?.onChange("");
    for (const f of active) f.onChange("");
  };

  return (
    <div className="mb-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        {lead}
        {search && (
          <input
            className={`${fieldClass} min-w-0 flex-1 basis-48 sm:max-w-xs`}
            type="search"
            aria-label={search.label}
            placeholder={search.placeholder}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
          />
        )}
        {filters.map((f) => (
          <select
            key={f.id}
            className={fieldClass}
            aria-label={f.label}
            value={f.value}
            onChange={(e) => f.onChange(e.target.value)}
          >
            <option value="">{f.allLabel}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ))}
        {view && onView && (
          <div className="ml-auto">
            <ViewToggle value={view} onChange={onView} />
          </div>
        )}
      </div>

      {(active.length > 0 || searching || summary) && (
        <div className="mt-2 flex min-h-7 flex-wrap items-center gap-2 text-sm">
          {(active.length > 0 || searching) && (
            <>
              <span className="text-muted-foreground">Filters</span>
              {searching && search && (
                <Chip
                  text={`Search: ${search.value.trim()}`}
                  remove={`Remove search`}
                  onRemove={() => search.onChange("")}
                />
              )}
              {active.map((f) => (
                <Chip
                  key={f.id}
                  text={`${f.label}: ${f.options.find((o) => o.value === f.value)?.label ?? f.value}`}
                  remove={`Remove ${f.label} filter`}
                  onRemove={() => f.onChange("")}
                />
              ))}
              <button
                type="button"
                onClick={clearAll}
                className="font-semibold text-[#0F6B4F] underline dark:text-emerald-400"
              >
                Clear all
              </button>
            </>
          )}
          {summary && (
            <span className="ml-auto text-muted-foreground">{summary}</span>
          )}
        </div>
      )}
    </div>
  );
}

function Chip({
  text,
  remove,
  onRemove,
}: {
  text: string;
  remove: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 pl-3 pr-1.5 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
      <span className="max-w-56 truncate">{text}</span>
      <button
        type="button"
        aria-label={remove}
        onClick={onRemove}
        className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-emerald-200/70 dark:hover:bg-emerald-900"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}
