import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bypassHeaders, callSurfboard } from "@/ossg/host/surfboardClient";

describe("the sign-in wall of a staging Surfboard", () => {
  beforeEach(() => {
    vi.stubEnv("SURFBOARD_API_URL", "https://surfboard.example.test/");
    vi.stubEnv("SURFBOARD_LINK_SECRET", "link-secret-for-tests");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const answer = () =>
    vi.fn(
      async () =>
        new Response(JSON.stringify({ success: true, data: { ok: true } }), {
          status: 200,
        })
    );
  const sentHeaders = (fetchMock: ReturnType<typeof answer>) =>
    (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
      .headers as Record<string, string>;

  it("adds nothing when no bypass is set", () => {
    vi.stubEnv("SURFBOARD_PROTECTION_BYPASS", "");
    expect(bypassHeaders()).toEqual({});
  });

  it("sends Vercel's header with the call when a bypass is set", async () => {
    vi.stubEnv("SURFBOARD_PROTECTION_BYPASS", "  bypass-for-tests ");
    const fetchMock = answer();
    vi.stubGlobal("fetch", fetchMock);
    await callSurfboard("GET", "/plans");
    const headers = sentHeaders(fetchMock);
    expect(headers["x-vercel-protection-bypass"]).toBe("bypass-for-tests");
    // The signed headers are still there.
    expect(headers["X-OSSG-Signature"]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("leaves the header off a call when no bypass is set", async () => {
    vi.stubEnv("SURFBOARD_PROTECTION_BYPASS", "");
    const fetchMock = answer();
    vi.stubGlobal("fetch", fetchMock);
    await callSurfboard("GET", "/plans");
    expect(sentHeaders(fetchMock)).not.toHaveProperty(
      "x-vercel-protection-bypass"
    );
  });
});
