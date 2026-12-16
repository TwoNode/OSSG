import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "OSSG Digital Operations",
  description: "Office of the State Surveyor-General: officers' platform.",
  // Officers only: kept out of search engines.
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
