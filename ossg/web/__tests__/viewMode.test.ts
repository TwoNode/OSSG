import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, readView, saveView, viewKey } from "@/ossg/web/viewMode";

/** A browser's storage, held in a map. */
const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe("how a table is shown", () => {
  it("opens as a list when nothing was chosen before", () => {
    expect(DEFAULT_VIEW).toBe("list");
    expect(readView(memory(), viewKey("regularization", "plans"))).toBe("list");
  });

  it("remembers the last choice", () => {
    const store = memory();
    const key = viewKey("regularization", "plans");
    saveView(store, key, "grid");
    expect(readView(store, key)).toBe("grid");
    saveView(store, key, "list");
    expect(readView(store, key)).toBe("list");
  });

  it("keeps a separate choice for each page and each table", () => {
    const store = memory();
    saveView(store, viewKey("regularization", "plans"), "grid");
    expect(readView(store, viewKey("revocation", "plans"))).toBe("list");
    expect(readView(store, viewKey("register", "pillars"))).toBe("list");
    saveView(store, viewKey("register", "pillars"), "grid");
    expect(readView(store, viewKey("register", "plan-numbers"))).toBe("list");
    expect(readView(store, viewKey("register", "pillars"))).toBe("grid");
  });

  it("falls back to the list for a value it does not understand", () => {
    const store = memory();
    store.setItem(viewKey("officers", "officers"), "carousel");
    expect(readView(store, viewKey("officers", "officers"))).toBe("list");
  });

  it("does not fail when the browser will not store anything", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => saveView(blocked, "k", "grid")).not.toThrow();
    expect(readView(blocked, "k")).toBe("list");
    expect(readView(undefined, "k")).toBe("list");
  });
});
