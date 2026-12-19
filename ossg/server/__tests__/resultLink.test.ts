import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resultSheetUrl,
  resultToken,
  resultTokenOk,
} from "@/ossg/server/resultLink";

afterEach(() => vi.unstubAllEnvs());

describe("the link to a Result sheet", () => {
  it("is the same for one Clearance, different for another, and keyed by the secret", () => {
    vi.stubEnv("JWT_SECRET", "secret-one");
    const a = resultToken("clearance-a");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(resultToken("clearance-a")).toBe(a);
    expect(resultToken("clearance-b")).not.toBe(a);
    vi.stubEnv("JWT_SECRET", "secret-two");
    expect(resultToken("clearance-a")).not.toBe(a);
  });

  it("opens only the Clearance it was made for", () => {
    vi.stubEnv("JWT_SECRET", "secret-one");
    const a = resultToken("clearance-a")!;
    expect(resultTokenOk("clearance-a", a)).toBe(true);
    expect(resultTokenOk("clearance-b", a)).toBe(false);
    expect(resultTokenOk("clearance-a", "")).toBe(false);
    expect(resultTokenOk("clearance-a", a.slice(0, -1))).toBe(false);
    expect(resultTokenOk("clearance-a", `${a}0`)).toBe(false);
    expect(resultTokenOk("clearance-a", "0".repeat(64))).toBe(false);
  });

  it("gives no link, and opens nothing, while the server has no secret", () => {
    vi.stubEnv("JWT_SECRET", "");
    expect(resultToken("clearance-a")).toBeNull();
    expect(resultSheetUrl("clearance-a")).toBeNull();
    expect(resultTokenOk("clearance-a", "0".repeat(64))).toBe(false);
  });

  it("points at this site and asks for the file to be saved", () => {
    vi.stubEnv("JWT_SECRET", "secret-one");
    vi.stubEnv("BASE_URL", "https://ossg.example.test/");
    const url = resultSheetUrl("clearance-a")!;
    expect(url).toBe(
      `https://ossg.example.test/result/clearance-a?t=${resultToken("clearance-a")}&print=1`
    );
  });
});
