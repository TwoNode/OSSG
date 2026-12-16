import { z } from "zod";
import { validateBody } from "@/ossg/host/http";
import { ok, withOssg } from "@/ossg/server/withOssg";
import {
  markAllRead,
  markRead,
} from "@/ossg/server/services/notificationService";

const readSchema = z.union([
  z.object({ id: z.string().min(1).max(60) }).strict(),
  z.object({ all: z.literal(true) }).strict(),
]);

export const POST = withOssg(async (req, { actor }) => {
  const target = await validateBody(req, readSchema);
  if ("id" in target) await markRead(actor.id, target.id);
  else await markAllRead(actor.id);
  return ok(null);
});
