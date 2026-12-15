/**
 * HOST ADAPTER: the Record Copy Verification engine, run here on the server (a
 * copy of Surfboard's, kept in lib/recordCopy/). See ossg/README.md.
 */
export { extractPdfTextAndItems } from "@/lib/recordCopy/pdfUtils";
export {
  extractFromPDFText,
  identifyAnchor,
  reconstructTraverse,
  scoreResults,
  shoelaceArea,
} from "@/lib/recordCopy/verification";
