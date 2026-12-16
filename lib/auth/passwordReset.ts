import crypto from "crypto";
import prisma from "@/lib/prisma";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { sendPasswordResetEmail } from "@/lib/mail/passwordEmail";
import { getSiteUrl } from "@/lib/siteUrl";
import { Platform } from "@/utils/platform";

const RESET_LINK_LIFETIME_MS = 60 * 60 * 1000;

/**
 * Issues a one-hour password reset link and emails it: a PasswordResetToken
 * (only the sha256 of the token is stored) and the email. The caller decides
 * who gets a link (an active account); this only builds and sends it. It never
 * says whether it did: routes answer the same way for a registered and an
 * unregistered email.
 */
export async function issuePasswordReset(user: {
  id: string;
  email: string;
  firstName: string | null;
  passwordHash: string | null;
}): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      platform: Platform.OSSG,
      tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
      expiresAt: new Date(Date.now() + RESET_LINK_LIFETIME_MS),
    },
  });

  const resetUrl = `${getSiteUrl()}${OSSG_CONFIG.resetPasswordPath}?token=${rawToken}`;
  await sendPasswordResetEmail({
    to: user.email,
    firstName: user.firstName ?? "",
    resetUrl,
    isFirstTimeSetup: !user.passwordHash,
  });

  // Local use only: mail is not always set up, and the token is never stored.
  if (process.env.NODE_ENV !== "production") {
    console.log(`[dev] password reset link for ${user.email}: ${resetUrl}`);
  }
}
