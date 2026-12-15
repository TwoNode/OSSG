/** @type {import('next').NextConfig} */
const nextConfig = {
  // Officers' pages are not for search engines (the layout also sets noindex).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      // The public verification page is the one address meant to be reached
      // from a printed QR code; it is still not indexed.
    ];
  },

  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],

  // The fonts read when a plan is signed (ossg/host/pdfRender.ts).
  outputFileTracingIncludes: {
    "/api/v1/ossg/cases/\\[caseId\\]/sign": ["./public/pdfjs/standard_fonts/*"],
  },
};

export default nextConfig;
