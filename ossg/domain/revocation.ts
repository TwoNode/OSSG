/**
 * Revocation's pillar table (ossg/docs/revocation.md). Its pillar numbers come
 * from offline work: they are read with the coordinates, confirmed by the
 * officer, and only ever compared with what is already held. Pure.
 */
import { header, plausible } from "./geometry";
import {
  openRing,
  withinTolerance,
  type Point,
  type Tolerance,
} from "./matching";

export type PillarRow = Point & { label: string };

export const MAX_LABEL = 60;

/** Spaces and case do not make two numbers different. */
export const labelKey = (label: string) =>
  label.replace(/\s+/g, "").toUpperCase();

const tidy = (label: string) =>
  label
    .replace(/\bZ\s*=\s*-?[\d.]+/gi, " ")
    .replace(/\b(at\s+)?point\b\s*,?/gi, " ")
    .replace(/[,;\t|]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s:=\-.]+|[\s:=\-]+$/g, "")
    .slice(0, MAX_LABEL);

/** A number that can be a coordinate, with "mE" or "mN" saying which. */
const COORDINATE =
  /(?<![\w.])(\d{6,7}(?:\.\d+)?)\s*(m\.?\s*[EN](?![A-Z]))?(?![\w.])/gi;

const AUTOCAD = /\bX\s*=\s*(-?[\d.]+)[\s,]+Y\s*=\s*(-?[\d.]+)/i;

function csvColumns(line: string) {
  const cells = line.split(/[,;\t]/).map(header);
  const find = (words: string[], short: string) =>
    cells.findIndex((c) => words.some((w) => c.includes(w)) || c === short);
  const easting = find(["easting"], "x");
  const northing = find(["northing"], "y");
  const label = find(["pillar", "beacon", "number", "label", "name"], "id");
  return easting >= 0 && northing >= 0 ? { easting, northing, label } : null;
}

/** What one line holds: coordinates and whatever else is written on it. */
function readLine(line: string): { point: Point | null; rest: string } {
  const acad = AUTOCAD.exec(line);
  if (acad) {
    const point = { easting: Number(acad[1]), northing: Number(acad[2]) };
    return { point, rest: line.replace(acad[0], " ") };
  }
  const found = [...line.matchAll(COORDINATE)].filter((m) =>
    plausible(Number(m[1]))
  );
  if (found.length < 2) return { point: null, rest: line };
  const [a, b] = found;
  const northFirst = /n$/i.test(a[2] ?? "") || /e$/i.test(b[2] ?? "");
  const [east, north] = northFirst ? [b, a] : [a, b];
  return {
    point: { easting: Number(east[1]), northing: Number(north[1]) },
    rest: line.replace(a[0], " ").replace(b[0], " "),
  };
}

/**
 * Pillar numbers and coordinates from a CSV, pasted AutoCAD text or plain lines.
 * A number on its own line belongs to the coordinates that follow it. A number
 * that cannot be found is left empty for the officer to type.
 */
export function parsePillarTable(text: string): PillarRow[] {
  let csv: ReturnType<typeof csvColumns> = null;
  let pending = "";
  const rows: PillarRow[] = [];

  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (!csv && rows.length === 0) {
      csv = csvColumns(line);
      if (csv) continue;
    }
    if (csv) {
      const cells = line.split(/[,;\t]/).map((c) => c.trim());
      const easting = Number(cells[csv.easting]);
      const northing = Number(cells[csv.northing]);
      if (plausible(easting) && plausible(northing)) {
        const label = csv.label >= 0 ? tidy(cells[csv.label] ?? "") : "";
        rows.push({ label, easting, northing });
      }
      continue;
    }
    const { point, rest } = readLine(line);
    if (point) {
      rows.push({ label: tidy(rest) || pending, ...point });
      pending = "";
    } else {
      // A short line with a digit in it reads as a pillar number.
      const alone = tidy(line);
      if (alone.length <= 30 && /\d/.test(alone) && !/[=:]/.test(alone)) {
        pending = alone;
      }
    }
  }
  return rows.length ? openRing(rows) : [];
}

export type PillarFlag = {
  /** This plan's pillar number. */
  label: string;
  /** "number": the corner has another number elsewhere. "place": the number is used elsewhere. */
  kind: "number" | "place";
  /** The other number, when the corner has one. */
  otherLabel: string;
  /** Where the other one is: "the register", a plan, or "this plan". */
  where: string;
};

export type KnownPillar = PillarRow & { where: string; crs: string };

/**
 * Where offline numbers disagree with what is already held. Coordinates are
 * compared only within one coordinate system.
 */
export function pillarFlags(
  rows: PillarRow[],
  crs: string,
  known: KnownPillar[],
  tolerance: Tolerance
): PillarFlag[] {
  const all: KnownPillar[][] = rows.map((_, i) => [
    ...known,
    ...rows
      .filter((__, j) => j !== i)
      .map((r) => ({ ...r, crs, where: "this plan" })),
  ]);
  const flags = rows.flatMap((row, i) =>
    all[i].flatMap((other): PillarFlag[] => {
      if (!row.label || !other.label || other.crs !== crs) return [];
      const samePlace = withinTolerance(row, other, tolerance);
      const sameNumber = labelKey(row.label) === labelKey(other.label);
      if (samePlace === sameNumber) return [];
      return [
        {
          label: row.label,
          kind: samePlace ? "number" : "place",
          otherLabel: other.label,
          where: other.where,
        },
      ];
    })
  );
  // Two rows of one plan say the same thing from each side.
  return [...new Map(flags.map((f) => [JSON.stringify(f), f])).values()];
}

export const flagText = (flag: PillarFlag) =>
  flag.kind === "number"
    ? `${flag.label}: the same corner is ${flag.otherLabel} in ${flag.where}.`
    : `${flag.label}: this number is at other coordinates in ${flag.where}.`;

/** What a pasted text or an edited table describes, before anything is saved. */
export type RevocationPreview = {
  rows: PillarRow[];
  areaSqm: number;
  areaName: string;
  /** False when another officer, or nobody, holds this area. */
  yours: boolean;
  flags: PillarFlag[];
};
