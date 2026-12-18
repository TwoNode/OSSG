/**
 * What a drawing check found, kept so a screen can show it the way Surfboard's
 * record copy result does: the reference coordinate, each leg (the bearing and
 * distance the coordinates give against the ones written on the drawing), the
 * corners for a picture of the traverse, and the area. Pure.
 */

export type LegView = {
  from: string;
  to: string;
  /** Degrees, from the plan's coordinates. */
  bearing: number;
  /** Metres, from the plan's coordinates. */
  distance: number;
  /** As written on the drawing; null when no matching one was found. */
  writtenBearing: number | null;
  writtenDistance: number | null;
  accepted: boolean;
  /** 0 to 100. */
  confidence: number;
};

export type VerificationDetails = {
  /** The coordinate written on the drawing that matched a corner. */
  reference: {
    easting: number;
    northing: number;
    corner: string;
    cornerEasting: number;
    cornerNorthing: number;
    /** Metres between the two. */
    residual: number;
  } | null;
  legs: LegView[];
  corners: { label: string; easting: number; northing: number }[];
  area: { computed: number; written: number | null; matches: boolean };
  /** Cautions about the traverse as a whole. */
  notes: string[];
};

type Leg = {
  fromId: string;
  toId: string;
  computedWCB: number;
  computedDist: number;
  extractedWCB: number | null;
  extractedDist: number | null;
  legPct: number;
  accepted: boolean;
};

type Anchor = {
  ref: { easting: number; northing: number };
  vertex: { id?: string; easting: number; northing: number };
  residual: number;
};

const round = (value: number, places: number) => {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
};
const orNull = (value: number | null | undefined, places: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? round(value, places)
    : null;

export function detailsFrom(found: {
  anchor: Anchor | null;
  scores: Leg[];
  corners: { id: string; easting: number; northing: number }[];
  area: { computed: number; written: number | null; matches: boolean };
  notes: string[];
}): VerificationDetails {
  const { anchor } = found;
  return {
    reference: anchor
      ? {
          easting: anchor.ref.easting,
          northing: anchor.ref.northing,
          corner: anchor.vertex.id ?? "",
          cornerEasting: anchor.vertex.easting,
          cornerNorthing: anchor.vertex.northing,
          residual: round(anchor.residual, 3),
        }
      : null,
    legs: found.scores.map((leg) => ({
      from: String(leg.fromId),
      to: String(leg.toId),
      bearing: round(leg.computedWCB, 4),
      distance: round(leg.computedDist, 2),
      writtenBearing: orNull(leg.extractedWCB, 4),
      writtenDistance: orNull(leg.extractedDist, 2),
      accepted: leg.accepted,
      confidence: Math.round(leg.legPct),
    })),
    corners: found.corners.map((c) => ({
      label: c.id,
      easting: c.easting,
      northing: c.northing,
    })),
    area: {
      computed: round(found.area.computed, 3),
      written: orNull(found.area.written, 3),
      matches: found.area.matches,
    },
    notes: found.notes,
  };
}

/** How a result reads, in Surfboard's own words. */
export const VERDICTS = {
  PASSED: { label: "VERIFIED - PASS", tone: "success" },
  NEEDS_REVIEW: { label: "NEEDS REVIEW", tone: "warning" },
  FAILED: { label: "NOT VERIFIED - FAIL", tone: "error" },
} as const;

/** The colour of a leg's confidence bar: 95 and over green, 80 and over amber, else red. */
export const confidenceTone = (percent: number) =>
  percent >= 95 ? "success" : percent >= 80 ? "warning" : "error";
