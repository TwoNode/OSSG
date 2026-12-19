/**
 * The traverse as drawing coordinates: the corners fitted into a box, northing
 * upwards, and each leg as a segment between two of them. Pure.
 */
import type { VerificationDetails } from "@/ossg/domain/verificationDetails";

export type TraverseDrawing = {
  width: number;
  height: number;
  corners: { label: string; x: number; y: number }[];
  /** Where each leg runs, in the order of `details.legs`; null when a corner is unknown. */
  segments: ({ x1: number; y1: number; x2: number; y2: number } | null)[];
};

export function traverseDrawing(
  details: Pick<VerificationDetails, "corners" | "legs">,
  width = 320,
  height = 200,
  pad = 28
): TraverseDrawing | null {
  const { corners, legs } = details;
  if (corners.length < 3) return null;
  const eastings = corners.map((c) => c.easting);
  const northings = corners.map((c) => c.northing);
  const minE = Math.min(...eastings);
  const minN = Math.min(...northings);
  const spanE = Math.max(...eastings) - minE || 1;
  const spanN = Math.max(...northings) - minN || 1;
  // One scale for both axes, so the plot is not stretched.
  const scale = Math.min((width - pad * 2) / spanE, (height - pad * 2) / spanN);
  const offsetX = (width - spanE * scale) / 2;
  const offsetY = (height - spanN * scale) / 2;
  const placed = corners.map((c) => ({
    label: c.label,
    x: offsetX + (c.easting - minE) * scale,
    y: height - offsetY - (c.northing - minN) * scale,
  }));
  const byLabel = new Map(placed.map((c) => [c.label, c]));
  return {
    width,
    height,
    corners: placed,
    segments: legs.map((leg) => {
      const from = byLabel.get(leg.from);
      const to = byLabel.get(leg.to);
      return from && to ? { x1: from.x, y1: from.y, x2: to.x, y2: to.y } : null;
    }),
  };
}
