import { describe, expect, it } from "vitest";
import { bucketKey, folderFrom } from "@/ossg/domain/storageKeys";

describe("folderFrom", () => {
  it("is null when nothing is set", () => {
    expect(folderFrom(undefined)).toBeNull();
    expect(folderFrom("")).toBeNull();
    expect(folderFrom("  /  ")).toBeNull();
  });

  it("drops spaces and slashes round a folder name", () => {
    expect(folderFrom(" /ossg-staging/ ")).toBe("ossg-staging");
    expect(folderFrom("env/ossg-staging")).toBe("env/ossg-staging");
  });

  it("refuses anything that is not a plain folder name", () => {
    for (const bad of ["../x", "a/../b", "a//b", "a b", "a*", "ossg\\x", "."]) {
      expect(() => folderFrom(bad)).toThrow(/plain folder name/);
    }
  });
});

describe("bucketKey", () => {
  const key = "ossg/cases/abc/pdf";

  it("leaves a key as it is when no folder is set, or the folder is ossg", () => {
    expect(bucketKey(key, null)).toBe(key);
    expect(bucketKey(key, "ossg")).toBe(key);
    expect(bucketKey("elsewhere/x", null)).toBe("elsewhere/x");
  });

  it("swaps the first part for the folder, keeping the rest", () => {
    expect(bucketKey(key, "ossg-staging")).toBe("ossg-staging/cases/abc/pdf");
    expect(bucketKey("ossg/incoming/u/1/", "ossg-staging")).toBe(
      "ossg-staging/incoming/u/1/"
    );
  });

  it("never writes outside OSSG's own keys once a folder is set", () => {
    expect(() => bucketKey("other/x", "ossg-staging")).toThrow(/ossg\//);
    expect(() => bucketKey("ossgx/x", "ossg-staging")).toThrow(/ossg\//);
  });

  it("keeps two installations' files apart for the same database key", () => {
    expect(bucketKey(key, "ossg-staging")).not.toBe(bucketKey(key, null));
  });
});
