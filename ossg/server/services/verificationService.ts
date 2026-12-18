/**
 * Record copy verification of a plan\u2019s PDF, run on the server against the
 * coordinates and numbers the platform holds (ossg/docs/regularization.md).
 */
import {
  extractFromPDFText,
  extractPdfTextAndItems,
  identifyAnchor,
  reconstructTraverse,
  scoreResults,
  shoelaceArea,
} from "@/ossg/host/recordCopy";
import type { VerificationView } from "@/ossg/domain/cases";
import type { Point } from "@/ossg/domain/matching";
import { hasReadableText, missingNumbers } from "@/ossg/domain/verification";
import { detailsFrom } from "@/ossg/domain/verificationDetails";
import { getSetting } from "@/ossg/server/services/settingsService";

export type DrawingCheck = Pick<
  VerificationView,
  "status" | "score" | "problems" | "details"
>;

const failed = (problem: string): DrawingCheck => ({
  status: "FAILED",
  score: null,
  problems: [problem],
  details: null,
});

export async function checkDrawing(
  pdf: Buffer,
  plan: {
    corners: Point[];
    pillarLabels: string[];
    /** Checked against the drawing when given; null leaves it unchecked. */
    planNumber: string | null;
  }
): Promise<DrawingCheck> {
  let text: { allText: string; allItems: string[] };
  try {
    // The reader takes over the memory it is given, so it gets a copy.
    text = await extractPdfTextAndItems(Buffer.from(pdf));
  } catch {
    return failed("The PDF could not be opened.");
  }
  if (!hasReadableText(text.allText)) {
    return {
      status: "NEEDS_REVIEW",
      score: null,
      problems: [
        "The drawing has no readable text (a scan?), so it could not be checked.",
      ],
      details: null,
    };
  }

  const { value: set } = await getSetting("verification.tolerances");
  const tolerances = {
    tolAnchor: set.anchor,
    tolWCB: set.bearing,
    tolDist: set.distance,
    tolArea: set.area,
    tolPass: set.pass,
    tolWarn: set.pass,
  };
  const vertices = plan.corners.map((c, i) => ({
    ...c,
    id: plan.pillarLabels[i],
  }));
  const read = extractFromPDFText(text.allText, text.allItems);
  const anchor = identifyAnchor(read.refCoords, vertices, set.anchor);
  if (!anchor?.withinTol) {
    return failed(
      "No reference coordinate on the drawing matches a corner of this plan."
    );
  }

  const traverse = reconstructTraverse(
    anchor,
    read.bearings,
    read.distances,
    vertices,
    set.bearing,
    set.distance
  );
  const area = shoelaceArea(vertices);
  // The written area closest to the computed one.
  const written: number | null = read.pdfAreas.length
    ? read.pdfAreas.reduce((best, a) =>
        Math.abs(a.sqm - area) < Math.abs(best.sqm - area) ? a : best
      ).sqm
    : null;
  const areaMatch = written != null && Math.abs(area - written) <= set.area;
  const result = scoreResults(
    traverse,
    tolerances,
    areaMatch,
    written,
    written == null
  );

  const problems = [
    ...result.errors.map((e: { msg: string }) => e.msg.trim()),
    ...(written == null ? ["No area is written on the drawing."] : []),
    ...(written != null && !areaMatch
      ? [
          `The area on the drawing (${written} sqm) differs from the coordinates (${area.toFixed(3)} sqm).`,
        ]
      : []),
    ...missingNumbers(text.allText, plan.planNumber, plan.pillarLabels),
  ];
  if (result.overall < set.pass) {
    problems.push(
      `The score is ${result.overall.toFixed(1)}%, below ${set.pass}%.`
    );
  }
  return {
    status: problems.length ? "FAILED" : "PASSED",
    score: Math.round(result.overall * 10) / 10,
    problems,
    details: detailsFrom({
      anchor,
      scores: result.scores,
      corners: vertices,
      area: { computed: area, written, matches: areaMatch },
      notes: traverse.warnings ?? [],
    }),
  };
}
