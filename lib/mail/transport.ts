import { createTransport, type SendMailOptions } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

/**
 * The one way mail leaves the app.
 *
 * With `ZEPTOMAIL_TOKEN` set, mail goes through ZeptoMail, Zoho's sender for transactional mail,
 * so a run of plan shares or tickets does not hit the sending limits of an ordinary mailbox.
 * Without it, mail goes through the Zoho Mail account in `EMAIL_USER` / `EMAIL_PASS`.
 *
 * There is no fall-back from one to the other: a wrong token or an unverified domain must show up
 * as a failure. To switch ZeptoMail off, remove the token and deploy.
 * Setting it up: docs/integrations/zeptomail.md.
 */

const DEFAULT_ZEPTOMAIL_HOST = "smtp.zeptomail.com";
const DEFAULT_ZEPTOMAIL_FROM = "notification@twonodetechnologies.com";

export interface OutgoingMail {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  /** The name the recipient sees. The address is always the sender's own. */
  fromName?: string;
  attachments?: SendMailOptions["attachments"];
}

interface Route {
  from: string | undefined;
  replyTo?: string;
  options: SMTPTransport.Options;
}

// Read at send time, not at import, so each environment's own settings apply.
function currentRoute(): Route {
  const mailbox = process.env.EMAIL_USER;
  const token = process.env.ZEPTOMAIL_TOKEN?.trim();

  if (!token) {
    return {
      from: mailbox,
      options: {
        service: "Zoho",
        auth: { user: mailbox, pass: process.env.EMAIL_PASS },
      },
    };
  }

  const from = process.env.ZEPTOMAIL_FROM?.trim() || DEFAULT_ZEPTOMAIL_FROM;
  return {
    from,
    // The sending address need not be a mailbox, so replies go where they always went.
    replyTo: mailbox && mailbox !== from ? mailbox : undefined,
    options: {
      host: process.env.ZEPTOMAIL_HOST?.trim() || DEFAULT_ZEPTOMAIL_HOST,
      port: 587,
      secure: false,
      // Refuse to send the token over an unencrypted connection.
      requireTLS: true,
      auth: { user: "emailapikey", pass: token },
    },
  };
}

/** Sends one message. Throws if the sender refuses it; callers decide what that means. */
export async function deliverMail({ fromName, ...message }: OutgoingMail) {
  const { from, replyTo, options } = currentRoute();

  return createTransport(options).sendMail({
    ...message,
    from: fromName ? `"${fromName}" <${from}>` : from,
    ...(replyTo ? { replyTo } : {}),
  });
}

/** Signs in to the current sender without sending anything. Throws if it is refused. */
export async function verifyMailRoute() {
  await createTransport(currentRoute().options).verify();
}
