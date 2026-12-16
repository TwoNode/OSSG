import { OSSG_CONFIG } from "@/ossg/domain/config";
import { createSetPasswordToken } from "@/ossg/host/authTables";
import { getSiteUrl } from "@/ossg/host/mail";

const INVITE_LIFETIME_MS = 72 * 60 * 60 * 1000;

/** The link a new officer follows to set their first password. Single use, 72 hours. */
export async function createSetPasswordLink(officerId: string) {
  const token = await createSetPasswordToken(officerId, INVITE_LIFETIME_MS);
  return `${getSiteUrl()}${OSSG_CONFIG.resetPasswordPath}?token=${token}`;
}
