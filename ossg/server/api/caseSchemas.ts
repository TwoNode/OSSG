import { NextResponse } from "next/server";
import { z } from "zod";
import { COORDINATE_SYSTEMS } from "@/ossg/domain/geometry";
import { AmbiguousCornersError } from "@/ossg/server/services/registerService";

export const coordinateFields = {
  crs: z.enum(
    COORDINATE_SYSTEMS.map((c) => c.code) as ["EPSG:26331", "EPSG:26332"]
  ),
  coordinates: z.string().min(1).max(40_000),
  picks: z.record(z.string().max(4), z.string().max(60)).optional(),
};

/** A corner that needs picking is answered with the choices, not only a sentence. */
export async function withChoices(
  run: () => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof AmbiguousCornersError)) throw err;
    return NextResponse.json(
      {
        success: false as const,
        error: err.message,
        details: { corners: err.corners },
      },
      { status: 409 }
    );
  }
}
