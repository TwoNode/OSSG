import { describe, expect, it } from "vitest";
import { navPages } from "@/ossg/web/nav";

const both = {
  isSuperAdmin: false,
  directRoute: false,
  roles: ["ZONAL_OFFICER", "REVOCATION_OFFICER_1", "CLEARANCE_CHARTING"],
} as Parameters<typeof navPages>[0];

const badgeOf = (
  pages: ReturnType<typeof navPages>,
  url: string
): string | undefined => pages.find((p) => p.url === url)?.badge;

describe("navPages, counts of what is waiting", () => {
  it("has no count before they are loaded or when nothing waits", () => {
    for (const waiting of [undefined, null]) {
      expect(navPages(both, waiting).every((p) => p.badge === undefined)).toBe(
        true
      );
    }
    const none = { regularization: 0, revocation: 0, clearanceApplications: 0 };
    expect(navPages(both, none).every((p) => p.badge === undefined)).toBe(true);
  });

  it("puts each count on its own service, and only there", () => {
    const pages = navPages(both, {
      regularization: 3,
      revocation: 120,
      clearanceApplications: 1,
    });
    expect(badgeOf(pages, "/ossg/regularization")).toBe("3");
    expect(badgeOf(pages, "/ossg/revocation")).toBe("99+");
    expect(badgeOf(pages, "/ossg/clearance-applications")).toBe("1");
    const counted = pages
      .filter((p) => p.badge !== undefined)
      .map((p) => p.url);
    expect(counted).toEqual([
      "/ossg/clearance-applications",
      "/ossg/regularization",
      "/ossg/revocation",
    ]);
  });

  it("draws the eye with the count, and leaves the administration pages alone", () => {
    const admin = navPages(
      { isSuperAdmin: true, directRoute: false, roles: ["ZONAL_OFFICER"] },
      { regularization: 2, revocation: 0, clearanceApplications: 0 }
    );
    expect(admin.filter((p) => p.badge !== undefined)).toEqual([
      expect.objectContaining({
        url: "/ossg/regularization",
        badgeAttention: true,
      }),
    ]);
  });
});
