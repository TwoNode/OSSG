/**
 * HOST ADAPTER: the two rows OSSG writes into the host's sign-in tables. The
 * host's own reset-password and session code reads them back, so their shape
 * follows lib/auth/passwordReset.ts and lib/auth/session.ts. See
 * ossg/README.md "Dependencies on the host".
 */
import crypto from "crypto";
import prisma from "@/lib/prisma";
import type { Prisma } from "@/prisma/generated";
import { Platform } from "@/utils/platform";

/** A one-time set-password token. Only its hash is stored; the token is returned once. */
export async function createSetPasswordToken(
  userId: string,
  lifetimeMs: number
): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  await prisma.passwordResetToken.create({
    data: {
      userId,
      platform: Platform.OSSG,
      tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + lifetimeMs),
    },
  });
  return token;
}

/** Ends every signed-in session an officer has. */
export async function revokeSessions(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<void> {
  await tx.refreshToken.updateMany({
    where: { userId, platform: Platform.OSSG, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
