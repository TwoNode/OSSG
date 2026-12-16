import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { SIGNATURE_RULES } from "@/ossg/domain/signing";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  addSignature,
  listSignatures,
} from "@/ossg/server/services/signatureService";

const schema = z
  .object({
    officerId: z.string().uuid(),
    name: z.string().trim().min(1).max(120),
    designation: z.string().trim().min(1).max(120),
    effectiveFrom: z.string().date(),
    image: z
      .string()
      .base64()
      .max(Math.ceil((SIGNATURE_RULES.maxBytes * 4) / 3) + 4),
  })
  .strict();

export const GET = withOssg(async () => ok(await listSignatures()), {
  superAdmin: true,
});

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await addSignature(actor, await validateBody(req, schema))),
  { superAdmin: true }
);
