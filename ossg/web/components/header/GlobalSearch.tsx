"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { BookMarked, FileText, Search, User, X } from "lucide-react";
import type { OfficerView } from "@/ossg/domain/officers";
import type {
  PillarRow,
  PlanNumberRow,
  RegisterPage,
} from "@/ossg/domain/register";
import { ossgFetch } from "@/ossg/web/apiClient";
import { navPages } from "@/ossg/web/nav";
import { useMe } from "@/ossg/web/session";

const PER_GROUP = 5;

type Result = {
  group: string;
  title: string;
  detail?: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
};

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * One box for pages, pillar numbers, plan numbers and (for the Super Admin)
 * officers. Opened with "/" or Ctrl+K. On a phone it is a button that opens the
 * box over the header.
 */
export function GlobalSearch() {
  const me = useMe();
  const router = useRouter();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  /** The box covering the header on a narrow screen. */
  const [overlay, setOverlay] = useState(false);
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<{ q: string; results: Result[] }>();
  const officers = useRef<Promise<OfficerView[]> | null>(null);

  const term = q.trim().toLowerCase();

  useEffect(() => {
    if (term.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const query = encodeURIComponent(term);
      if (me.isSuperAdmin) {
        officers.current ??= ossgFetch<OfficerView[]>("/officers");
      }
      const [pillars, plans, people] = await Promise.all([
        ossgFetch<RegisterPage<PillarRow>>(`/register/pillars?q=${query}`),
        ossgFetch<RegisterPage<PlanNumberRow>>(
          `/register/plan-numbers?q=${query}`
        ),
        officers.current ?? [],
      ]).catch(() => [null, null, [] as OfficerView[]] as const);
      if (!current) return;

      setFound({
        q: term,
        results: [
          ...(pillars?.rows.slice(0, PER_GROUP).map((p) => ({
            group: "Pillars",
            title: p.label,
            detail: `E ${p.easting.toFixed(2)} · N ${p.northing.toFixed(2)}`,
            url: `/ossg/register?q=${encodeURIComponent(p.label)}`,
            icon: BookMarked,
          })) ?? []),
          ...(plans?.rows.slice(0, PER_GROUP).map((p) => ({
            group: "Plan numbers",
            title: p.number,
            url: `/ossg/register?tab=plan-numbers&q=${encodeURIComponent(p.number)}`,
            icon: FileText,
          })) ?? []),
          ...people
            .filter((o) =>
              `${o.firstName} ${o.lastName} ${o.email}`
                .toLowerCase()
                .includes(term)
            )
            .slice(0, PER_GROUP)
            .map((o) => ({
              group: "Officers",
              title: `${o.firstName} ${o.lastName}`,
              detail: o.email,
              url: `/ossg/admin/officers?q=${encodeURIComponent(o.email)}`,
              icon: User,
            })),
        ],
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, me.isSuperAdmin]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const shortcut =
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typingIn(event.target));
      if (!shortcut || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      setOverlay(true);
      // After the box is shown: it is hidden on a narrow screen until now.
      setTimeout(() => input.current?.focus(), 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pages: Result[] = navPages(me)
    .filter((page) => !term || page.label.toLowerCase().includes(term))
    .map((page) => ({
      group: "Pages",
      title: page.label,
      url: page.url,
      icon: page.icon,
    }));
  const searching = term.length >= 2 && found?.q !== term;
  const results = [
    ...pages,
    ...(term.length >= 2 && found?.q === term ? found.results : []),
  ];
  const selected = Math.min(active, results.length - 1);

  function close() {
    setOpen(false);
    setOverlay(false);
    input.current?.blur();
  }

  function go(result: Result) {
    setQ("");
    close();
    // A new list even when already on that page.
    router.push(result.url);
  }

  return (
    <>
      <button
        type="button"
        aria-label="Search"
        onClick={() => {
          setOverlay(true);
          setTimeout(() => input.current?.focus(), 0);
        }}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white hover:bg-white/20 md:hidden"
      >
        <Search className="h-4 w-4" />
      </button>

      <div
        className={`${overlay ? "fixed inset-x-0 top-0 z-40 flex h-16 items-center gap-2 bg-[#0A3B2D] px-3" : "hidden"} md:relative md:flex md:h-auto md:w-full md:max-w-md md:items-center md:bg-transparent md:px-0 md:dark:bg-transparent`}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <input
            ref={input}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={
              open && selected >= 0 ? `${listId}-${selected}` : undefined
            }
            aria-label="Search pillar numbers, plan numbers, officers and pages"
            placeholder="Search numbers, officers, pages"
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            // Late enough for a click on a result to land first.
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setOpen(true);
                setActive(
                  (selected + step + results.length) % (results.length || 1)
                );
              }
              if (e.key === "Enter" && results[selected]) {
                go(results[selected]);
              }
            }}
            className="h-9 w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-10 text-sm text-white outline-none placeholder:text-white/55 focus:border-white/50 focus:bg-white/15"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-white/25 px-1.5 text-[11px] text-white/60 md:block">
            /
          </kbd>
        </div>
        <button
          type="button"
          aria-label="Close search"
          onClick={close}
          className="rounded-lg p-2 text-white hover:bg-white/10 md:hidden"
        >
          <X className="h-5 w-5" />
        </button>

        {open && (
          <div
            id={listId}
            role="listbox"
            aria-label="Search results"
            className="absolute left-2 right-2 top-full z-40 max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-background p-1 text-foreground shadow-lg md:left-0 md:right-0 md:mt-2"
          >
            {results.map((result, i) => {
              const Icon = result.icon;
              return (
                <div key={`${result.group}-${result.url}-${result.title}`}>
                  {result.group !== results[i - 1]?.group && (
                    <p className="px-2 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
                      {result.group}
                    </p>
                  )}
                  <button
                    type="button"
                    role="option"
                    id={`${listId}-${i}`}
                    aria-selected={i === selected}
                    tabIndex={-1}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(result)}
                    className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm ${i === selected ? "bg-muted" : ""}`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{result.title}</span>
                      {result.detail && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {result.detail}
                        </span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
            {searching && (
              <p className="px-2 py-2 text-sm text-muted-foreground">
                Searching…
              </p>
            )}
            {!searching && results.length === 0 && (
              <p className="px-2 py-2 text-sm text-muted-foreground">
                Nothing found.
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
