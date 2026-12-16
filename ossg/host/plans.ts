/**
 * HOST ADAPTER: Surfboard's plan numbers, which surveyors type themselves. OSSG
 * only asks, so that an official number is never one already in use. Asked of
 * Surfboard over its API (ossg/host/surfboardClient.ts). See ossg/README.md.
 */
import { callSurfboard } from "@/ossg/host/surfboardClient";

/** True when any Surfboard plan, deleted ones included, holds this number. */
export async function isPlanNumberTaken(
  _db: unknown,
  number: string
): Promise<boolean> {
  const { taken } = await callSurfboard<{ taken: boolean }>(
    "POST",
    "/plan-numbers/check",
    { number }
  );
  return taken;
}
