import { describe, expect, it } from "vitest";
import {
  confidenceTone,
  detailsFrom,
  VERDICTS,
} from "@/ossg/domain/verificationDetails";

const leg = (over: Record<string, unknown> = {}) => ({
  fromId: "A",
  toId: "B",
  computedWCB: 90.000012,
  computedDist: 20.004,
  extractedWCB: 90,
  extractedDist: 20,
  legPct: 97.6,
  accepted: true,
  ...over,
});

describe("detailsFrom", () => {
  const found = {
    anchor: {
      ref: { easting: 540000, northing: 720000 },
      vertex: { id: "A", easting: 540000.2, northing: 720000 },
      residual: 0.2000004,
    },
    scores: [
      leg(),
      leg({
        fromId: "B",
        toId: "C",
        extractedWCB: null,
        extractedDist: null,
        legPct: 0,
        accepted: false,
      }),
    ],
    corners: [
      { id: "A", easting: 540000, northing: 720000 },
      { id: "B", easting: 540020, northing: 720000 },
      { id: "C", easting: 540020, northing: 720030 },
    ],
    area: { computed: 300.00049, written: 300, matches: true },
    notes: ["1 CSV leg(s) not found in extracted text"],
  };

  it("keeps each leg with its numbers rounded as they are shown", () => {
    const details = detailsFrom(found);
    expect(details.legs[0]).toEqual({
      from: "A",
      to: "B",
      bearing: 90,
      distance: 20,
      writtenBearing: 90,
      writtenDistance: 20,
      accepted: true,
      confidence: 98,
    });
    expect(details.legs[1]).toMatchObject({
      writtenBearing: null,
      writtenDistance: null,
      accepted: false,
      confidence: 0,
    });
  });

  it("keeps the reference coordinate, the corners, the area and the notes", () => {
    const details = detailsFrom(found);
    expect(details.reference).toEqual({
      easting: 540000,
      northing: 720000,
      corner: "A",
      cornerEasting: 540000.2,
      cornerNorthing: 720000,
      residual: 0.2,
    });
    expect(details.corners.map((c) => c.label)).toEqual(["A", "B", "C"]);
    expect(details.area).toEqual({
      computed: 300,
      written: 300,
      matches: true,
    });
    expect(details.notes).toEqual(found.notes);
  });

  it("has no reference when none matched, and no written area when none is", () => {
    const details = detailsFrom({
      ...found,
      anchor: null,
      area: { computed: 300, written: null, matches: false },
    });
    expect(details.reference).toBeNull();
    expect(details.area.written).toBeNull();
  });
});

describe("how a result reads", () => {
  it("uses Surfboard's words for the verdict", () => {
    expect(VERDICTS.PASSED.label).toBe("VERIFIED - PASS");
    expect(VERDICTS.NEEDS_REVIEW.label).toBe("NEEDS REVIEW");
    expect(VERDICTS.FAILED.label).toBe("NOT VERIFIED - FAIL");
  });

  it("colours a leg's bar green from 95, amber from 80, else red", () => {
    expect(confidenceTone(100)).toBe("success");
    expect(confidenceTone(95)).toBe("success");
    expect(confidenceTone(94)).toBe("warning");
    expect(confidenceTone(80)).toBe("warning");
    expect(confidenceTone(79)).toBe("error");
    expect(confidenceTone(0)).toBe("error");
  });
});
