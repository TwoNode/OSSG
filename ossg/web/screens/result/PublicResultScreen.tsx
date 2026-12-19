import type { Metadata } from "next";
import { PublicResult } from "./PublicResult";

export const metadata: Metadata = {
  title: "Result sheet | Office of the State Surveyor-General",
  // Reached from an email only; never listed, and the link is not passed on to the map tile servers.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function PublicResultScreen() {
  return <PublicResult />;
}
