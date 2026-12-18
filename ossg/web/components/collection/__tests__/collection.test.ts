import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Collection } from "../Collection";
import { CollectionToolbar, type FilterSpec } from "../CollectionToolbar";
import { Pager } from "@/ossg/web/components/ui";

const rows = [
  { id: "a", name: "Plan A" },
  { id: "b", name: "Plan B" },
];

const show = (view: "list" | "grid", withCard = true) =>
  renderToStaticMarkup(
    createElement(Collection<(typeof rows)[number]>, {
      rows,
      view,
      keyOf: (r) => r.id,
      renderRow: (r) => createElement("span", null, `row ${r.name}`),
      renderCard: withCard
        ? (r) => createElement("span", null, `card ${r.name}`)
        : undefined,
      empty: "Nothing here.",
    })
  );

describe("the rows of a table", () => {
  it("is a divided list in the list view", () => {
    const html = show("list");
    expect(html).toContain("divide-y");
    expect(html).toContain("row Plan A");
    expect(html).toContain("row Plan B");
    expect(html).not.toContain("card Plan A");
  });

  it("is a grid of cards in the grid view", () => {
    const html = show("grid");
    expect(html).toContain("grid-cols");
    expect(html).toContain("card Plan A");
    expect(html).toContain("card Plan B");
    expect(html).not.toContain("row Plan A");
  });

  it("puts the row's own contents in the card when no card is given", () => {
    expect(show("grid", false)).toContain("row Plan A");
  });

  it("says Loading until the first answer, and why when there is nothing", () => {
    const base = {
      view: "list" as const,
      keyOf: (r: { id: string }) => r.id,
      renderRow: () => null,
      empty: "No plan matches that.",
    };
    expect(
      renderToStaticMarkup(
        createElement(Collection<{ id: string }>, { ...base, rows: undefined })
      )
    ).toContain("Loading…");
    expect(
      renderToStaticMarkup(
        createElement(Collection<{ id: string }>, { ...base, rows: [] })
      )
    ).toContain("No plan matches that.");
  });
});

const stage = (value: string): FilterSpec => ({
  id: "stage",
  label: "Stage",
  allLabel: "All stages",
  value,
  options: [
    { value: "ZONAL", label: "With Zonal Officer" },
    { value: "SIGNED", label: "Signed" },
  ],
  onChange: () => {},
});

const bar = (props: Partial<Parameters<typeof CollectionToolbar>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CollectionToolbar, {
      view: "list",
      onView: () => {},
      search: {
        value: "",
        onChange: () => {},
        label: "Search plans",
        placeholder: "Search number, name or area",
      },
      filters: [stage("")],
      ...props,
    })
  );

describe("the bar above a table", () => {
  it("has the search, the filters and the view switch", () => {
    const html = bar();
    expect(html).toContain('aria-label="Search plans"');
    expect(html).toContain("All stages");
    expect(html).toContain("With Zonal Officer");
    expect(html).toContain('aria-label="List view"');
    expect(html).toContain('aria-label="Grid view"');
  });

  it("marks the chosen view", () => {
    expect(bar({ view: "grid" })).toMatch(
      /aria-pressed="true"[^>]*aria-label="Grid view"/
    );
    expect(bar({ view: "list" })).toMatch(
      /aria-pressed="true"[^>]*aria-label="List view"/
    );
  });

  it("shows nothing about filters while none is on", () => {
    const html = bar();
    expect(html).not.toContain("Clear all");
    expect(html).not.toContain("Remove");
  });

  it("shows a chip for each filter that is on, and a way to clear them", () => {
    const html = bar({ filters: [stage("ZONAL")] });
    expect(html).toContain("Stage: With Zonal Officer");
    expect(html).toContain('aria-label="Remove Stage filter"');
    expect(html).toContain("Clear all");
  });

  it("shows the search as a chip too", () => {
    const html = bar({
      search: {
        value: "  bello ",
        onChange: () => {},
        label: "Search plans",
        placeholder: "x",
      },
    });
    expect(html).toContain("Search: bello");
    expect(html).toContain('aria-label="Remove search"');
  });
});

describe("the pager under a table", () => {
  const pager = (page: number, total: number) =>
    renderToStaticMarkup(
      createElement(Pager, { page, total, pageSize: 20, onPage: () => {} })
    );

  it("says which rows show and offers the pages", () => {
    const html = pager(2, 134);
    expect(html).toContain("Showing 21 to 40 of 134");
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Next");
    expect(html).toContain('aria-label="Page 7"');
  });

  it("only counts when everything fits on one page", () => {
    const html = pager(1, 3);
    expect(html).toContain("Showing 1 to 3 of 3");
    expect(html).not.toContain("Next");
  });

  it("is absent for an empty table", () => {
    expect(pager(1, 0)).toBe("");
  });
});
