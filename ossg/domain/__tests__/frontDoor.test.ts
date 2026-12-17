import { describe, expect, it } from "vitest";
import { isAsset, routeHost, type FrontDoorConfig } from "../frontDoor";
import { findState, parseOnboarded } from "../states";

const lagos = findState("lagos")!;
const ogun = findState("ogun")!;
const only: FrontDoorConfig = {
  rootDomain: "surveyorgeneral.org",
  onboarded: [lagos],
};
const two: FrontDoorConfig = {
  rootDomain: "surveyorgeneral.org",
  onboarded: parseOnboarded("lagos,ogun").states,
};

const visit = (
  host: string,
  pathname: string,
  extra: Partial<{
    search: string;
    method: string;
    storedState: string | null;
  }> = {}
) => ({
  host,
  pathname,
  search: "",
  method: "GET",
  storedState: null,
  ...extra,
});

describe("the front door", () => {
  it("does nothing at all without a root domain, or without a state taken on", () => {
    const off = { rootDomain: null, onboarded: [lagos] };
    expect(
      routeHost(visit("www.surveyorgeneral.org", "/ossg/login"), off)
    ).toEqual({ action: "pass" });
    const none = { rootDomain: "surveyorgeneral.org", onboarded: [] };
    expect(
      routeHost(visit("www.surveyorgeneral.org", "/ossg/login"), none)
    ).toEqual({ action: "pass" });
  });

  it("shows only the landing page to a visitor with no stored state", () => {
    for (const host of ["www.surveyorgeneral.org", "surveyorgeneral.org"]) {
      expect(routeHost(visit(host, "/"), only)).toEqual({ action: "pass" });
    }
  });

  it("sends a visitor with a stored, valid state to that state's own landing page", () => {
    expect(
      routeHost(
        visit("www.surveyorgeneral.org", "/", { storedState: "lagos" }),
        only
      )
    ).toEqual({ action: "redirect", to: "https://lagos.surveyorgeneral.org/" });
    expect(
      routeHost(visit("surveyorgeneral.org", "/", { storedState: "ogun" }), two)
    ).toEqual({ action: "redirect", to: "https://ogun.surveyorgeneral.org/" });
  });

  it("does not trust a stored state that is invalid or not taken on", () => {
    for (const storedState of [
      "narnia",
      "staging",
      "www",
      "ogun",
      "",
      "LAGOS ",
    ]) {
      expect(
        routeHost(visit("www.surveyorgeneral.org", "/", { storedState }), only)
      ).toEqual({ action: "pass" });
    }
  });

  it("lets the landing page's own files through", () => {
    for (const path of [
      "/_next/static/chunks/app.js",
      "/_next/image",
      "/OSSG_Logo.png",
      "/favicon.ico",
      "/robots.txt",
    ]) {
      expect(routeHost(visit("www.surveyorgeneral.org", path), only)).toEqual({
        action: "pass",
      });
    }
    expect(isAsset("/ossg/login")).toBe(false);
    expect(isAsset("/verify/abc_DEF-123")).toBe(false);
  });

  it("sends every other page and call to the state, path and query kept", () => {
    expect(
      routeHost(
        visit("www.surveyorgeneral.org", "/ossg/login", {
          search: "?next=%2Fossg",
        }),
        only
      )
    ).toEqual({
      action: "redirect",
      to: "https://lagos.surveyorgeneral.org/ossg/login?next=%2Fossg",
    });
    expect(
      routeHost(
        visit("surveyorgeneral.org", "/verify/abc", { method: "POST" }),
        only
      )
    ).toEqual({
      action: "redirect",
      to: "https://lagos.surveyorgeneral.org/verify/abc",
    });
    expect(
      routeHost(visit("www.surveyorgeneral.org", "/api/v1/ossg/setup"), only)
    ).toEqual({
      action: "redirect",
      to: "https://lagos.surveyorgeneral.org/api/v1/ossg/setup",
    });
  });

  it("with several states and none stored, sends other pages back to the landing page", () => {
    expect(
      routeHost(visit("www.surveyorgeneral.org", "/ossg/login"), two)
    ).toEqual({
      action: "redirect",
      to: "https://www.surveyorgeneral.org/",
    });
    expect(
      routeHost(
        visit("www.surveyorgeneral.org", "/ossg/login", {
          storedState: "ogun",
        }),
        two
      )
    ).toEqual({
      action: "redirect",
      to: "https://ogun.surveyorgeneral.org/ossg/login",
    });
  });

  it("stores the state when a page is opened at that state's own address, once", () => {
    expect(routeHost(visit("lagos.surveyorgeneral.org", "/"), only)).toEqual({
      action: "remember",
      slug: "lagos",
    });
    expect(
      routeHost(visit("lagos.surveyorgeneral.org", "/ossg/login"), only)
    ).toEqual({
      action: "remember",
      slug: "lagos",
    });
    // Already stored: nothing to set.
    expect(
      routeHost(
        visit("lagos.surveyorgeneral.org", "/", { storedState: "lagos" }),
        only
      )
    ).toEqual({ action: "pass" });
    // Files, calls the page makes, and anything but a page opening do not store it.
    for (const [path, method] of [
      ["/_next/static/a.js", "GET"],
      ["/OSSG_Logo.png", "GET"],
      ["/api/v1/ossg/me", "GET"],
      ["/ossg/login", "POST"],
    ] as const) {
      expect(
        routeHost(visit("lagos.surveyorgeneral.org", path, { method }), only)
      ).toEqual({
        action: "pass",
      });
    }
  });

  it("leaves staging, previews and local addresses exactly as they are", () => {
    for (const host of [
      "staging.surveyorgeneral.org",
      "ossg-staging.vercel.app",
      "ossg-production-abc123-rojitechs-projects.vercel.app",
      "localhost:3000",
      "ogun.surveyorgeneral.org", // a state not taken on has no address yet
      "evil-surveyorgeneral.org",
      "surveyorgeneral.org.evil.example",
    ]) {
      for (const path of ["/", "/ossg/login", "/api/v1/ossg/setup"]) {
        expect(
          routeHost(visit(host, path, { storedState: "lagos" }), only)
        ).toEqual({
          action: "pass",
        });
      }
    }
  });

  it("reads the host without its case, its port or a trailing dot", () => {
    expect(
      routeHost(visit("WWW.SurveyorGeneral.org:443", "/ossg/login"), only)
    ).toMatchObject({
      action: "redirect",
    });
    expect(
      routeHost(visit("www.surveyorgeneral.org.", "/ossg/login"), only)
    ).toMatchObject({
      action: "redirect",
    });
  });
});
