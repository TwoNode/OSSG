import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const open = (
  url: string,
  options: { method?: string; cookie?: string } = {}
) =>
  proxy(
    new NextRequest(url, {
      method: options.method ?? "GET",
      headers: options.cookie ? { cookie: options.cookie } : {},
    })
  );

afterEach(() => vi.unstubAllEnvs());

describe("proxy.ts", () => {
  it("does nothing while no root domain is set, as on staging and on a developer's machine", () => {
    const response = open("https://www.surveyorgeneral.org/ossg/login");
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  describe("with the root domain set", () => {
    const stub = () => {
      vi.stubEnv("OSSG_ROOT_DOMAIN", "surveyorgeneral.org");
      vi.stubEnv("OSSG_ONBOARDED_STATES", "lagos");
    };

    it("shows only the landing page at the front door", () => {
      stub();
      const response = open("https://www.surveyorgeneral.org/");
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("set-cookie")).toBeNull();
    });

    it("sends the rest to the state with a temporary redirect, path and query kept", () => {
      stub();
      const response = open("https://www.surveyorgeneral.org/ossg/login?a=1");
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        "https://lagos.surveyorgeneral.org/ossg/login?a=1"
      );
    });

    it("stores the state in a cookie the front door can read, and then uses it", () => {
      stub();
      const stored = open("https://lagos.surveyorgeneral.org/");
      const cookie = stored.headers.get("set-cookie") ?? "";
      expect(cookie).toContain("ossg_state=lagos");
      expect(cookie).toContain("Domain=.surveyorgeneral.org");
      expect(cookie).toMatch(/Secure/i);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=lax/i);
      expect(cookie).toMatch(/Max-Age=31536000/i);

      const back = open("https://www.surveyorgeneral.org/", {
        cookie: "ossg_state=lagos",
      });
      expect(back.status).toBe(307);
      expect(back.headers.get("location")).toBe(
        "https://lagos.surveyorgeneral.org/"
      );
    });

    it("ignores a stored state that is not one, and leaves staging alone", () => {
      stub();
      const bad = open("https://www.surveyorgeneral.org/", {
        cookie: "ossg_state=narnia",
      });
      expect(bad.headers.get("x-middleware-next")).toBe("1");
      const staging = open("https://staging.surveyorgeneral.org/ossg/login", {
        cookie: "ossg_state=lagos",
      });
      expect(staging.headers.get("x-middleware-next")).toBe("1");
      expect(staging.headers.get("set-cookie")).toBeNull();
    });

    it("takes Lagos when no states are listed, and ignores what is not a state", () => {
      vi.stubEnv("OSSG_ROOT_DOMAIN", "surveyorgeneral.org");
      vi.stubEnv("OSSG_ONBOARDED_STATES", "");
      expect(
        open("https://www.surveyorgeneral.org/ossg/login").headers.get(
          "location"
        )
      ).toBe("https://lagos.surveyorgeneral.org/ossg/login");

      vi.stubEnv("OSSG_ONBOARDED_STATES", "narnia");
      expect(
        open("https://www.surveyorgeneral.org/ossg/login").headers.get(
          "x-middleware-next"
        )
      ).toBe("1");
    });
  });
});
