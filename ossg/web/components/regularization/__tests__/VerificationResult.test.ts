import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VerificationResult } from "@/ossg/web/components/regularization/VerificationResult";
import type { VerificationDetails } from "@/ossg/domain/verificationDetails";

const leg = (from: string, to: string, accepted: boolean) => ({
  from,
  to,
  bearing: 90,
  distance: 20,
  writtenBearing: accepted ? 90 : null,
  writtenDistance: accepted ? 20 : null,
  accepted,
  confidence: accepted ? 98 : 0,
});

const details: VerificationDetails = {
  reference: {
    easting: 540000,
    northing: 720000,
    corner: "A",
    cornerEasting: 540000,
    cornerNorthing: 720000,
    residual: 0,
  },
  legs: [leg("A", "B", true), leg("B", "C", true), leg("C", "A", false)],
  corners: [
    { label: "A", easting: 0, northing: 0 },
    { label: "B", easting: 20, northing: 0 },
    { label: "C", easting: 20, northing: 30 },
  ],
  area: { computed: 300, written: 300, matches: true },
  notes: ["1 CSV leg(s) not found in extracted text"],
};

const html = (props: Parameters<typeof VerificationResult>[0]["result"]) =>
  renderToStaticMarkup(createElement(VerificationResult, { result: props }));

describe("VerificationResult", () => {
  it("shows the verdict, the match, each leg, the picture and the issues", () => {
    const out = html({
      status: "FAILED",
      score: 62.4,
      problems: ["The score is 62.4%, below 95%."],
      current: true,
      details,
    });
    expect(out).toContain("NOT VERIFIED - FAIL");
    expect(out).toContain("Overall match: 62%");
    expect(out).toContain("<svg");
    expect(out).toContain("A → B");
    expect(out).toContain("Agrees");
    expect(out).toContain("Does not agree");
    expect(out).toContain("The score is 62.4%, below 95%.");
    expect(out).toContain("1 CSV leg(s) not found in extracted text");
    expect(out).toContain("Reference coordinate");
    expect(out).not.toContain("The plan changed after");
  });

  it("reads a check made before the detail was kept, from the summary alone", () => {
    const out = html({
      status: "PASSED",
      score: 99,
      problems: [],
      current: true,
      details: null,
    });
    expect(out).toContain("VERIFIED - PASS");
    expect(out).not.toContain("<svg");
    expect(out).not.toContain("<table");
  });

  it("says when the plan changed after the check", () => {
    expect(
      html({
        status: "NEEDS_REVIEW",
        score: null,
        problems: [
          "The drawing has no readable text (a scan?), so it could not be checked.",
        ],
        current: false,
        details: null,
      })
    ).toContain("The plan changed after the drawing was checked");
  });
});
