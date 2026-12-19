import { describe, expect, it } from "vitest";
import { mapStyle, returnTargets, stageLabel } from "../cases";

describe("cases", () => {
  it("colours a plan by stage, and red once it is returned", () => {
    expect(mapStyle("ZONAL", false).outline).toBe(true);
    expect(mapStyle("EXAMINATION", false).outline).toBe(false);
    const colours = (
      ["EXAMINATION", "SURVEYOR_GENERAL", "SIGNED"] as const
    ).map((stage) => mapStyle(stage, false).color);
    expect(new Set(colours).size).toBe(3);
    expect(mapStyle("ZONAL", true)).toEqual({
      color: "#DC2626",
      outline: false,
    });
    expect(stageLabel("ZONAL", true)).toBe("Returned · With Zonal Officer");
  });

  it("returns a plan only to an earlier stage", () => {
    expect(returnTargets("REGULARIZATION", "ZONAL")).toEqual([]);
    expect(returnTargets("REGULARIZATION", "ZSO")).toEqual(["ZONAL"]);
    expect(returnTargets("REGULARIZATION", "EXAMINATION")).toEqual(["ZSO"]);
    expect(returnTargets("REGULARIZATION", "SURVEYOR_GENERAL")).toEqual([
      "ZONAL",
      "ZSO",
      "EXAMINATION",
    ]);
    expect(returnTargets("REGULARIZATION", "SIGNED")).toEqual([]);
  });
});
