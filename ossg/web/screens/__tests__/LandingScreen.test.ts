import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { OSSG_SERVICES } from "@/ossg/domain/roles";

/** The page as the browser first gets it. */
async function render() {
  const { default: LandingScreen } = await import("../LandingScreen");
  return renderToStaticMarkup(createElement(LandingScreen));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the public front page", () => {
  it("shows all four services, by the names the platform uses", async () => {
    const page = await render();
    expect(OSSG_SERVICES).toHaveLength(4);
    for (const service of OSSG_SERVICES) {
      expect(page).toContain(service.title.replace("&", "&amp;"));
    }
  });

  it("lets an officer sign in from the top, the hero and the foot", async () => {
    const page = await render();
    const links =
      page.match(new RegExp(`href="${OSSG_CONFIG.loginPath}"`, "g")) ?? [];
    expect(links.length).toBeGreaterThanOrEqual(3);
  });

  it("names who works each service from the platform's own roles", async () => {
    const page = await render();
    for (const label of [
      "Clearance Charting Officer",
      "Zonal Officer",
      "Examination Officer",
      "Revocation Officer 1",
      "Director Cadastral",
      "Surveyor General",
    ]) {
      expect(page).toContain(label);
    }
  });

  it("links to the surveyors' portal and the Certificate of Deposit only when their addresses are set", async () => {
    vi.stubEnv("SURFBOARD_API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL", "");
    const without = await render();
    expect(without).not.toContain("Surveyors: apply online");
    expect(without).not.toContain("Open Certificate of Deposit");

    vi.resetModules();
    vi.stubEnv("SURFBOARD_API_URL", "https://surfboard.example.test/");
    vi.stubEnv(
      "NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL",
      "https://surfboard.example.test/surfboard-mda/dashboard"
    );
    const withLinks = await render();
    expect(withLinks).toContain(
      'href="https://surfboard.example.test/surfboard/dashboard/clearance"'
    );
    expect(withLinks).toContain(
      'href="https://surfboard.example.test/surfboard-mda/dashboard"'
    );
    // Both leave the site, so both open in a new tab without handing over the opener.
    expect(withLinks.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
  });

  it("asks for nothing and shows no officer's data", async () => {
    const page = await render();
    expect(page).not.toMatch(/<form|<input|type="password"/);
  });
});
