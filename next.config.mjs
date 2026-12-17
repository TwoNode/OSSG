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

  // The Clearance application pages used to live under another address. Notifications
  // saved before the rename still link there, so the old pages forward to the new ones
  // (the API addresses did not change).
  async redirects() {
    return [
      {
        source: "/ossg/surfboard-clearance/:path*",
        destination: "/ossg/clearance-applications/:path*",
        permanent: false,
      },
    ];
  },

  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],

  // The fonts read when a plan is signed (ossg/host/pdfRender.ts).
  outputFileTracingIncludes: {
    "/api/v1/ossg/cases/\\[caseId\\]/sign": ["./public/pdfjs/standard_fonts/*"],
  },
};

export default nextConfig;
