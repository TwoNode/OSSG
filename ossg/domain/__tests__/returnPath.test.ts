import { describe, expect, it } from "vitest";
import { loginUrlFor, RETURN_PARAM } from "../returnPath";

const back = (url: string) =>
  new URL(url, "https://x.test").searchParams.get(RETURN_PARAM);

describe("loginUrlFor", () => {
  it("brings the officer back to the page they were opening", () => {
    const url = loginUrlFor({ pathname: "/ossg/regularization/abc" });
    expect(url.startsWith("/ossg/login?")).toBe(true);
    expect(back(url)).toBe("/ossg/regularization/abc");
  });

  it("keeps the query of that page", () => {
    const url = loginUrlFor({
      pathname: "/ossg/clearance-applications/map",
      search: "?area=ikeja&q=a%20b&x=1&y=2",
    });
    expect(back(url)).toBe(
      "/ossg/clearance-applications/map?area=ikeja&q=a%20b&x=1&y=2"
    );
  });

  it("always gives a plain path on this site", () => {
    const url = loginUrlFor({
      pathname: "/ossg/regularization/abc",
      search: "?tab=map&note=a&b",
    });
    const path = back(url)!;
    expect(path.startsWith("/")).toBe(true);
    expect(path.startsWith("//")).toBe(false);
    expect(path).not.toMatch(/[\\\u0000-\u001f]/);
  });

  it("ignores a closing slash", () => {
    expect(back(loginUrlFor({ pathname: "/ossg/clearance/" }))).toBe(
      "/ossg/clearance"
    );
  });

  it("gives the plain sign-in address for the start page and the sign-in pages", () => {
    for (const pathname of [
      "/ossg",
      "/ossg/",
      "/ossg/login",
      "/ossg/reset-password",
      "/ossg/setup",
    ]) {
      expect(loginUrlFor({ pathname, search: "?a=1" }), pathname).toBe(
        "/ossg/login"
      );
    }
  });

  it("gives the plain sign-in address for anything outside the platform", () => {
    for (const pathname of ["/", "/verify/abc", "/ossgx/a", "//evil.example"]) {
      expect(loginUrlFor({ pathname }), pathname).toBe("/ossg/login");
    }
  });

  it("does not carry an absurdly long address", () => {
    const url = loginUrlFor({
      pathname: "/ossg/clearance",
      search: "?q=" + "a".repeat(3000),
    });
    expect(url).toBe("/ossg/login");
  });
});
