import { describe, expect, it } from "vitest";
import { pageWindow, showingText } from "@/ossg/web/pagination";

describe("page numbers", () => {
  it("shows every page when there are few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps the ends and the pages beside the current one, with gaps", () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, "gap", 20]);
    expect(pageWindow(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(pageWindow(20, 20)).toEqual([1, "gap", 19, 20]);
    expect(pageWindow(2, 20)).toEqual([1, 2, 3, "gap", 20]);
  });

  it("says which rows are on the page", () => {
    expect(showingText(1, 20, 134)).toBe("Showing 1 to 20 of 134");
    expect(showingText(7, 20, 134)).toBe("Showing 121 to 134 of 134");
    expect(showingText(1, 20, 3)).toBe("Showing 1 to 3 of 3");
  });

  it("says nothing when there is nothing, and does not invent rows past the end", () => {
    expect(showingText(1, 20, 0)).toBe("");
    expect(showingText(9, 20, 134)).toBe("134 in all");
  });
});
