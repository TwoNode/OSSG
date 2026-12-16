/**
 * HOST ADAPTER: Surfboard's surveyors, looked up by SURCON number for a direct
 * Clearance. Read only, asked of Surfboard over its API. See ossg/README.md.
 */
import type { SurveyorFound } from "@/ossg/domain/clearance";
import { callSurfboard } from "@/ossg/host/surfboardClient";

export async function surveyorBySurcon(
  number: string
): Promise<SurveyorFound | null> {
  return callSurfboard<SurveyorFound | null>(
    "GET",
    `/surveyors/by-surcon?number=${encodeURIComponent(number)}`
  );
}
