import { deliverMail, type OutgoingMail } from "@/lib/mail/transport";

/** Sends one message and says whether it went; never throws. */
export const sendMail = async ({
  to,
  subject,
  text = "",
  html = "",
  fromName,
}: OutgoingMail) => {
  try {
    const info = await deliverMail({ to, subject, text, html, fromName });
    console.log("Email sent:", info.response);
    return { success: true, info };
  } catch (error) {
    console.error("Error sending email:", error);
    return { success: false, error: "Failed to send email" };
  }
};
