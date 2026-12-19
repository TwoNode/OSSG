import { describe, expect, it } from "vitest";
import { changeText } from "@/ossg/web/components/clearance/AmendPlanPanel";

describe("what a corner's pillar number does when a plan changes", () => {
  it("says it in words", () => {
    expect(changeText({ kind: "kept", label: "PBSN0001" })).toBe(
      "Keeps PBSN0001"
    );
    expect(changeText({ kind: "moved", label: "PBSN0002" })).toBe(
      "PBSN0002 moves here"
    );
    expect(changeText({ kind: "registered", label: "PBSN0003" })).toBe(
      "Already PBSN0003"
    );
    expect(changeText({ kind: "new", label: "PBSN0004" })).toBe(
      "New number PBSN0004"
    );
    expect(changeText({ kind: "ambiguous", candidates: [] })).toBe(
      "Pick a pillar"
    );
    expect(changeText({ kind: "pending" })).toMatch(/Check again/);
  });
});
