import { afterEach, describe, expect, it, vi } from "vitest";
import { getSiteUrl } from "@/lib/siteUrl";

afterEach(() => vi.unstubAllEnvs());

const only = (values: Record<string, string>) => {
  for (const name of [
    "BASE_URL",
    "VERCEL_ENV",
    "VERCEL_URL",
    "VERCEL_BRANCH_URL",
    "VERCEL_PROJECT_PRODUCTION_URL",
  ]) {
    vi.stubEnv(name, values[name] ?? "");
  }
};

describe("the address used in links that leave the app", () => {
  it("is BASE_URL when set", () => {
    only({ BASE_URL: "https://ossg.example.test/" });
    expect(getSiteUrl()).toBe("https://ossg.example.test");
  });

  it("is Vercel's own address when BASE_URL is missing", () => {
    only({
      VERCEL_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "ossg.vercel.app",
    });
    expect(getSiteUrl()).toBe("https://ossg.vercel.app");
    only({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "ossg-dev.vercel.app" });
    expect(getSiteUrl()).toBe("https://ossg-dev.vercel.app");
  });

  it("is never another product's site", () => {
    only({});
    expect(getSiteUrl()).toBe("http://localhost:3000");
  });
});
