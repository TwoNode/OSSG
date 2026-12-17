import { onImagery } from "@/ossg/host/geo";

type LonLat = [number, number];

/**
 * A parcel moved by the Lagos shift, ready to draw. PlanMap does this to every
 * shape it is given, so no screen has to remember it. The pillars move with the
 * corners and a ring that was closed stays closed. The shape it was made from is
 * not touched.
 */
export function shiftShape<
  T extends { ring: LonLat[]; pillars?: { label: string; at: LonLat }[] },
>(shape: T): T {
  return {
    ...shape,
    ring: shape.ring.map(onImagery),
    ...(shape.pillars && {
      pillars: shape.pillars.map((p) => ({ ...p, at: onImagery(p.at) })),
    }),
  };
}
