import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  createOfficer,
  listOfficers,
} from "@/ossg/server/services/officerService";
import { officerFields } from "./schemas";

export const GET = withOssg(async () => ok(await listOfficers()), {
  superAdmin: true,
});

const createSchema = z.object({ email: z.string().email(), ...officerFields });

export const POST = withOssg(
  async (req, { actor }) =>
    ok(await createOfficer(actor, await validateBody(req, createSchema))),
  { superAdmin: true }
);
