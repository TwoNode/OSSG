import { OSSG_CONFIG } from "@/ossg/domain/config";
import { sendMail } from "@/ossg/host/mail";
import { surfboardPageUrl } from "@/ossg/host/surfboardClient";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Tells a surveyor what happened to their application. Best effort: the answer
 * is also on their Surfboard page, so a mail that fails changes nothing.
 */
export async function sendApplicationEmail(args: {
  to: string;
  name: string;
  subject: string;
  lines: string[];
  /** The page of the application on Surfboard. */
  path: string;
}): Promise<void> {
  try {
    const url = surfboardPageUrl(args.path);
    const greeting = args.name ? `Hi ${args.name},` : "Hi,";
    await sendMail({
      to: args.to,
      subject: args.subject,
      text: [greeting, ...args.lines, url].filter(Boolean).join("\n\n"),
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1a1a1a"><p>${escapeHtml(greeting)}</p>${args.lines
        .map((l) => `<p>${escapeHtml(l)}</p>`)
        .join(
          ""
        )}${url ? `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:${OSSG_CONFIG.colors.green};color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">Open the application</a></p>` : ""}</div>`,
      fromName: `${OSSG_CONFIG.name} · TwoNode Technologies`,
    });
  } catch (err) {
    console.error("OSSG application email failed", err);
  }
}
