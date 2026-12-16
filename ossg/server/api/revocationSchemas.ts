import { z } from "zod";
import { COORDINATE_SYSTEMS, MAX_CORNERS } from "@/ossg/domain/geometry";
import { MAX_LABEL } from "@/ossg/domain/revocation";

export const crsField = z.enum(
  COORDINATE_SYSTEMS.map((c) => c.code) as ["EPSG:26331", "EPSG:26332"]
);

export const rowsField = z
  .array(
    z
      .object({
        label: z.string().max(MAX_LABEL),
        easting: z.number().finite(),
        northing: z.number().finite(),
      })
      .strict()
  )
  .min(3, "A parcel needs at least three corners.")
  .max(MAX_CORNERS);

export const planNumberField = z.string().trim().min(1).max(100);
export const versionField = z.number().int().min(1);
