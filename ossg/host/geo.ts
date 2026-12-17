/** HOST ADAPTER: projected coordinates to longitude and latitude. See ossg/README.md "Dependencies on the host". */
import { shiftLonLatByMetres, utmToLonLat } from "@/lib/geo/crs";

export { utmToLonLat };

/**
 * Metres moved on Lagos coordinates before they are drawn on Google's imagery,
 * so pillars sit on the ground they mark. The same value Surfboard starts with;
 * Surfboard lets an admin change its own, so keep the two in step by hand until
 * OSSG has a setting of its own.
 */
const LAGOS_SHIFT = { eastingShift: 3.051, northingShift: -6.999 };

export async function imageryShift(): Promise<{
  eastingShift: number;
  northingShift: number;
}> {
  return LAGOS_SHIFT;
}

/**
 * One longitude and latitude moved by the same Lagos shift, for drawing on a
 * map. Every map OSSG draws goes through this (web/components/map/PlanMap.tsx),
 * on every basemap, as Surfboard's map does. Only for drawing: stored and
 * printed coordinates are never shifted.
 */
export function onImagery([lon, lat]: [number, number]): [number, number] {
  return shiftLonLatByMetres(
    lon,
    lat,
    LAGOS_SHIFT.eastingShift,
    LAGOS_SHIFT.northingShift
  );
}
