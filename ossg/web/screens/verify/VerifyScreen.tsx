import type { Metadata } from "next";
import { VerifyPlan } from "./VerifyPlan";

export const metadata: Metadata = {
  title: "Verify a survey plan | Office of the State Surveyor-General",
  // Reached from a QR code only; never listed by search engines.
  robots: { index: false, follow: false },
};

export default function VerifyScreen() {
  return <VerifyPlan />;
}
