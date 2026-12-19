import { OSSG_CONFIG } from "@/ossg/domain/config";
import { sendMail } from "@/ossg/host/mail";
import { surfboardPageUrl } from "@/ossg/host/surfboardClient";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** A green button that opens `url`; nothing when there is no address. */
const button = (url: string | null | undefined, label: string) =>
  url
    ? `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:${OSSG_CONFIG.colors.green};color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(label)}</a></p>`
    : "";

/**
 * Tells a surveyor what happened to their application. Best effort: the answer
 * is also on their Surfboard page, so a mail that fails changes nothing.
 */
export async function sendApplicationEmail(args: {
  to: string;
  name: string;
  subject: string;
  lines: string[];
  /** The page of the application on Surfboard; left out for a direct Clearance, which has none. */
  path?: string;
  /** The link that opens and saves the Result sheet (resultSheetUrl), once a Clearance is approved. */
  resultUrl?: string | null;
}): Promise<void> {
  try {
    const url = args.path ? surfboardPageUrl(args.path) : null;
    const greeting = args.name ? `Hi ${args.name},` : "Hi,";
    await sendMail({
      to: args.to,
      subject: args.subject,
      text: [
        greeting,
        ...args.lines,
        args.resultUrl ? `Download the Result sheet: ${args.resultUrl}` : "",
        url,
      ]
        .filter(Boolean)
        .join("\n\n"),
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1a1a1a"><p>${escapeHtml(greeting)}</p>${args.lines
        .map((l) => `<p>${escapeHtml(l)}</p>`)
        .join(
          ""
        )}${button(args.resultUrl, "Download the Result sheet")}${button(url, "Open the application")}</div>`,
      fromName: `${OSSG_CONFIG.name} · TwoNode Technologies`,
    });
  } catch (err) {
    console.error("OSSG application email failed", err);
  }
}
