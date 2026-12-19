/**
 * Reading a parcel's corners and checking they make a shape. Pure: projected
 * metres only, never longitude and latitude.
 */
import type { Point } from "./matching";
import { openRing } from "./matching";

export const COORDINATE_SYSTEMS = [
  { code: "EPSG:26331", label: "Minna / UTM zone 31N (EPSG:26331)" },
  { code: "EPSG:26332", label: "Minna / UTM zone 32N (EPSG:26332)" },
] as const;

export type CrsCode = (typeof COORDINATE_SYSTEMS)[number]["code"];

export const MAX_CORNERS = 500;

export const plausible = (n: number) => n >= 100_000 && n <= 9_999_999;

/** "Easting (m)" and "EASTINGS" both read as an easting column. */
export const header = (cell: string) =>
  cell.toLowerCase().replace(/[^a-z0-9]/g, "");

function columns(line: string) {
  const cells = line.split(/[,;\t]/).map(header);
  const find = (long: string, short: string) =>
    cells.findIndex((c) => c.includes(long) || c === short);
  const easting = find("easting", "x");
  const northing = find("northing", "y");
  return easting >= 0 && northing >= 0 ? { easting, northing } : null;
}

/** "X= 540000.000 Y= 720000.000", as AutoCAD lists a point. */
const AUTOCAD = /\bX\s*=\s*(-?[\d.]+)[\s,]+Y\s*=\s*(-?[\d.]+)/i;

/** What the officer is told about corners that were left out. */
function repeatNote(lines: number[]): string {
  const shown = lines.slice(0, 5).map(String);
  const more = lines.length - shown.length;
  if (lines.length === 1) {
    return `Line ${lines[0]} repeats the corner before it, so it was left out.`;
  }
  const list =
    more > 0
      ? `${shown.join(", ")} and ${more} more`
      : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
  return `Lines ${list} repeat the corner before them, so they were left out.`;
}

/**
 * Corners that repeat the one before them are left out, and their lines are
 * said, so the officer is told and nothing is refused. A closing point equal to
 * the first is the normal way to close a ring and is not a repeat.
 */
function withoutRepeats(corners: Point[], lines: number[]) {
  const kept: Point[] = [];
  const left: number[] = [];
  corners.forEach((c, i) => {
    const before = kept.at(-1);
    if (
      before &&
      before.easting === c.easting &&
      before.northing === c.northing
    ) {
      left.push(lines[i]);
    } else {
      kept.push(c);
    }
  });
  return { kept, repeats: left.length ? [repeatNote(left)] : [] };
}

/**
 * Corners from a CSV with easting and northing columns, from pasted AutoCAD text,
 * or from plain "easting, northing" lines (a pillar name before them is ignored).
 * Lines with no coordinates in them are passed over.
 */
export function parseCoordinates(text: string): {
  corners: Point[];
  problems: string[];
  /** Corners left out for repeating the one before, said in words. */
  repeats: string[];
} {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const problems: string[] = [];
  const corners: Point[] = [];
  const cornerLines: number[] = [];
  let csv: { easting: number; northing: number } | null = null;

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const at = `Line ${i + 1}`;

    if (!csv && corners.length === 0) {
      const found = columns(line);
      if (found) {
        csv = found;
        return;
      }
    }

    let pair: number[] | null = null;
    if (csv) {
      const cells = line.split(/[,;\t]/).map((c) => c.trim());
      pair = [Number(cells[csv.easting]), Number(cells[csv.northing])];
      if (!pair.every(plausible)) {
        problems.push(`${at}: no easting and northing.`);
        return;
      }
    } else {
      const acad = AUTOCAD.exec(line);
      if (acad) {
        pair = [Number(acad[1]), Number(acad[2])];
      } else {
        const numbers = line
          .split(/[\s,;]+/)
          .map(Number)
          .filter(plausible);
        if (numbers.length === 0) return;
        if (numbers.length === 1) {
          problems.push(`${at}: only one coordinate.`);
          return;
        }
        pair = numbers.slice(0, 2);
      }
      if (!pair.every(plausible)) {
        problems.push(`${at}: not a projected coordinate.`);
        return;
      }
    }
    corners.push({ easting: pair[0], northing: pair[1] });
    cornerLines.push(i + 1);
  });

  const { kept, repeats } = withoutRepeats(corners, cornerLines);

  return {
    corners: kept.length ? openRing(kept) : [],
    problems:
      corners.length === 0 && problems.length === 0
        ? ["No coordinates found."]
        : problems,
    repeats,
  };
}

/** Square metres, by the shoelace formula, measured from the first corner. */
export function ringArea(corners: Point[]): number {
  const [o] = corners;
  let twice = 0;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    twice +=
      (a.easting - o.easting) * (b.northing - o.northing) -
      (b.easting - o.easting) * (a.northing - o.northing);
  });
  return Math.abs(twice) / 2;
}

const side = (a: Point, b: Point, p: Point) =>
  Math.sign(
    (b.easting - a.easting) * (p.northing - a.northing) -
      (b.northing - a.northing) * (p.easting - a.easting)
  );

/** Whether `p`, known to be on the line through a and b, is between them. */
const between = (a: Point, b: Point, p: Point) =>
  p.easting >= Math.min(a.easting, b.easting) &&
  p.easting <= Math.max(a.easting, b.easting) &&
  p.northing >= Math.min(a.northing, b.northing) &&
  p.northing <= Math.max(a.northing, b.northing);

/** Crossing or touching. */
function meet(a: Point, b: Point, c: Point, d: Point) {
  const [s1, s2, s3, s4] = [
    side(a, b, c),
    side(a, b, d),
    side(c, d, a),
    side(c, d, b),
  ];
  if (s1 !== s2 && s3 !== s4 && s1 && s2 && s3 && s4) return true;
  return (
    (s1 === 0 && between(a, b, c)) ||
    (s2 === 0 && between(a, b, d)) ||
    (s3 === 0 && between(c, d, a)) ||
    (s4 === 0 && between(c, d, b))
  );
}

/** What stops these corners being a parcel; empty when nothing does. */
export function ringProblems(corners: Point[]): string[] {
  const n = corners.length;
  if (n < 3) return ["A parcel needs at least three corners."];
  if (n > MAX_CORNERS) return [`More than ${MAX_CORNERS} corners.`];

  const problems: string[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % n];
    if (a.easting === b.easting && a.northing === b.northing) {
      problems.push(`Corners ${i + 1} and ${((i + 1) % n) + 1} are the same.`);
    }
  });
  if (problems.length) return problems;

  for (let i = 0; i < n; i++) {
    // Sides that share a corner are skipped: they always touch.
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (meet(corners[i], corners[i + 1], corners[j], corners[(j + 1) % n])) {
        return [`The sides from corner ${i + 1} and corner ${j + 1} cross.`];
      }
    }
  }
  if (ringArea(corners) < 1) return ["The shape has no area."];
  return [];
}
