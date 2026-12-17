import { describe, expect, it } from "vitest";
import { safeReturnTo } from "../safeReturnTo";

describe("safeReturnTo", () => {
  it("follows a plain path on this site, with its query", () => {
    expect(safeReturnTo("/ossg/regularization/abc")).toBe(
      "/ossg/regularization/abc"
    );
    expect(safeReturnTo("/ossg/clearance?stage=SIGNED&page=2")).toBe(
      "/ossg/clearance?stage=SIGNED&page=2"
    );
  });

  it("gives nothing for no value", () => {
    expect(safeReturnTo(null)).toBeNull();
    expect(safeReturnTo(undefined)).toBeNull();
    expect(safeReturnTo("")).toBeNull();
  });

  it("refuses an address on another site, however it is written", () => {
    for (const bad of [
      "https://evil.example/ossg",
      "http://evil.example",
      "//evil.example/ossg",
      "/\\evil.example",
      "/\\/evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "ossg/clearance",
      "/ossg/\r\nLocation: https://evil.example",
      "/ossg/\u0000",
    ]) {
      expect(safeReturnTo(bad), bad).toBeNull();
    }
  });
});
