import { OSSG_CONFIG } from "@/ossg/domain/config";
import { sendMail } from "@/ossg/host/mail";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** A new officer's link to set their first password. */
export const sendInviteEmail = async ({
  to,
  firstName,
  url,
}: {
  to: string;
  firstName: string;
  url: string;
}) => {
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const body =
    "An officer account was created for you on the Office of the Surveyor-General operations platform. Use the link below to set your password. It expires in 72 hours.";
  const ignore = "If you did not expect this, you can ignore this email.";
  return sendMail({
    to,
    subject: "Set up your OSSG officer account",
    text: `${greeting}\n\n${body}\n\n${url}\n\n${ignore}`,
    html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1a1a1a"><p>${escapeHtml(greeting)}</p><p>${body}</p><p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:${OSSG_CONFIG.colors.green};color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">Set up password</a></p><p style="color:#666;font-size:13px">${ignore}</p></div>`,
    fromName: `${OSSG_CONFIG.name} · TwoNode Technologies`,
  });
};
