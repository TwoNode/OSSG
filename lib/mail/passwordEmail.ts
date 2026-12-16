import { OSSG_CONFIG } from "@/ossg/domain/config";
import { deliverMail } from "@/lib/mail/transport";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * The password link. The emailed content may say whether the account had a
 * password yet; the web response never does, so nobody can probe for accounts.
 */
export async function sendPasswordResetEmail({
  to,
  firstName,
  resetUrl,
  isFirstTimeSetup,
}: {
  to: string;
  firstName: string;
  resetUrl: string;
  isFirstTimeSetup: boolean;
}) {
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const subject = isFirstTimeSetup
    ? `Set up your ${OSSG_CONFIG.name} password`
    : `Reset your ${OSSG_CONFIG.name} password`;
  const line = isFirstTimeSetup
    ? "Use the link below to set the password for your officer account."
    : "We received a request to reset your password. Use the link below to choose a new one.";
  const label = isFirstTimeSetup ? "Set up password" : "Reset password";
  const ignore =
    "This link expires in 1 hour. If you didn't request this, you can safely ignore this email.";
  return deliverMail({
    to,
    subject,
    text: `${greeting}\n\n${line}\n\n${resetUrl}\n\n${ignore}`,
    html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1a1a1a"><p>${escapeHtml(greeting)}</p><p>${line}</p><p style="margin:24px 0"><a href="${escapeHtml(resetUrl)}" style="background:${OSSG_CONFIG.colors.green};color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${label}</a></p><p style="color:#666;font-size:13px">${ignore}</p></div>`,
    fromName: OSSG_CONFIG.name,
  });
}
