import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { OSSG_SERVICES } from "@/ossg/domain/roles";

const MDA_SIGN_IN = "https://surfboard.example.test/surfboard-mda/dashboard";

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
  it("shows the four services, by the names the platform uses", async () => {
    vi.stubEnv("NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL", MDA_SIGN_IN);
    const page = await render();
    expect(OSSG_SERVICES).toHaveLength(4);
    for (const service of OSSG_SERVICES) {
      expect(page).toContain(service.title.replace("&", "&amp;"));
    }
  });

  it("takes Clearance, Regularization and Revocation straight to the officers' sign-in", async () => {
    vi.stubEnv("NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL", MDA_SIGN_IN);
    const page = await render();
    const toSignIn =
      page.match(new RegExp(`<a [^>]*href="${OSSG_CONFIG.loginPath}"`, "g")) ??
      [];
    expect(toSignIn).toHaveLength(3);
  });

  it("takes Certificate of Deposit to its own sign-in, and says nothing else outbound", async () => {
    vi.stubEnv("SURFBOARD_API_URL", "https://surfboard.example.test/");
    vi.stubEnv("NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL", MDA_SIGN_IN);
    const page = await render();
    expect(page).toContain(`href="${MDA_SIGN_IN}"`);
    // The one address that leaves the site, and no link to the surveyors' portal.
    expect(page.match(/href="https?:/g)).toHaveLength(1);
    expect(page).not.toContain("surfboard/dashboard/clearance");
    expect(page).not.toContain("Surveyors: apply online");
  });

  it("does not make a link of the Certificate of Deposit card when its address is not set", async () => {
    vi.stubEnv("NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL", "");
    const page = await render();
    expect(page).toContain("Certificate of Deposit");
    expect(page.match(/<a /g)).toHaveLength(3);
  });

  it("is only the seal and the four cards", async () => {
    vi.stubEnv("NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL", MDA_SIGN_IN);
    const page = await render();
    expect(page.match(/<img /g)).toHaveLength(1);
    expect(page).toContain(OSSG_CONFIG.logoPath.replace("/", "%2F"));
    for (const gone of [
      "Officer sign in",
      "Check a signed plan",
      "Worked by",
      "<footer",
      "<nav",
    ]) {
      expect(page).not.toContain(gone);
    }
  });

  it("asks for nothing and shows no officer's data", async () => {
    const page = await render();
    expect(page).not.toMatch(/<form|<input|type="password"/);
  });

  it("stops its motion for someone who asked their device for less", async () => {
    const page = await render();
    expect(page).toContain("prefers-reduced-motion: reduce");
  });
});
