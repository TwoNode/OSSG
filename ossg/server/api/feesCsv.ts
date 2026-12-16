import { ValidationError, validateBody } from "@/ossg/host/http";
import { z } from "zod";
import { ok, withOssg } from "@/ossg/server/withOssg";
import { findBandProblem, parseFeeCsv } from "@/ossg/domain/fees";

const schema = z.object({ csv: z.string().min(1).max(100_000) });

/** Reads an uploaded fee table and returns its rows. Nothing is saved until the settings screen saves them. */
export const POST = withOssg(
  async (req) => {
    const { csv } = await validateBody(req, schema);
    let bands;
    try {
      bands = parseFeeCsv(csv);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unreadable file";
      throw new ValidationError({ csv: message }, message);
    }
    const problem = findBandProblem(bands);
    if (problem) throw new ValidationError({ csv: problem }, problem);
    return ok({ bands });
  },
  { superAdmin: true }
);
