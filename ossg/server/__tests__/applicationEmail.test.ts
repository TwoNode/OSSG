import { afterEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn());
vi.mock("@/ossg/host/mail", () => ({ sendMail }));

import { sendApplicationEmail } from "@/ossg/server/applicationEmail";

const mail = {
  to: "surveyor@example.test",
  name: "Ada",
  subject: "A query on your Clearance application",
  lines: ["An officer has a question."],
  path: "/surfboard/dashboard/clearance/abc",
};

afterEach(() => {
  vi.unstubAllEnvs();
  sendMail.mockReset();
});

describe("the emails to a surveyor about their application", () => {
  it("links to the page on Surfboard, not on this site", async () => {
    vi.stubEnv("BASE_URL", "https://ossg.example.test");
    vi.stubEnv("SURFBOARD_API_URL", "https://surfboard.example.test/");
    await sendApplicationEmail(mail);
    const sent = sendMail.mock.calls[0][0];
    const url =
      "https://surfboard.example.test/surfboard/dashboard/clearance/abc";
    expect(sent.text).toContain(url);
    expect(sent.html).toContain(`href="${url}"`);
    expect(sent.text + sent.html).not.toContain("ossg.example.test");
  });

  it("leaves the link out when Surfboard is not set up", async () => {
    vi.stubEnv("SURFBOARD_API_URL", "");
    await sendApplicationEmail(mail);
    const sent = sendMail.mock.calls[0][0];
    expect(sent.text).toBe("Hi Ada,\n\nAn officer has a question.");
    expect(sent.html).not.toContain("href=");
  });
});
