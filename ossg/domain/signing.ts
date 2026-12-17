/**
 * Signing a plan: what a signature image must be, where the QR code and the
 * signature go on the page, and how fine the page is drawn. Pure.
 */

export const SIGNATURE_RULES = {
  maxBytes: 1024 * 1024,
  extensions: ["png", "jpg", "jpeg"],
};

export type ImageKind = "png" | "jpg";

/** What the first bytes say an image is, or null. */
export function imageKind(bytes: Uint8Array): ImageKind | null {
  const starts = (...head: number[]) => head.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (starts(0xff, 0xd8, 0xff)) return "jpg";
  return null;
}

export const PRINT_DPI = 300;
/** Above this a very large sheet is drawn coarser, so it still fits in memory. */
export const MAX_PIXELS = 60_000_000;

/** Pixels per PDF point for a page of this size. */
export function renderScale(widthPt: number, heightPt: number): number {
  return Math.min(PRINT_DPI / 72, Math.sqrt(MAX_PIXELS / (widthPt * heightPt)));
}

/** As the "signing.placement" setting holds it: shares of the page, in %. */
export type Placement = {
  qr: { xPct: number; yPct: number; sizePt: number };
  signature: { x1: number; x2: number; y1: number; y2: number };
};

export type Box = { x: number; y: number; width: number; height: number };

/**
 * Where to draw on a page of `width` by `height` pixels. The signature keeps its
 * shape and sits in the middle of its box; the QR code stays on the page.
 */
export function placeOnPage(
  page: { width: number; height: number },
  pxPerPt: number,
  placement: Placement,
  image: { width: number; height: number }
): { qr: Box; signature: Box } {
  const side = Math.min(placement.qr.sizePt * pxPerPt, page.width, page.height);
  const qr = {
    x: Math.min((placement.qr.xPct / 100) * page.width, page.width - side),
    y: Math.min((placement.qr.yPct / 100) * page.height, page.height - side),
    width: side,
    height: side,
  };

  const { x1, x2, y1, y2 } = placement.signature;
  const boxWidth = ((x2 - x1) / 100) * page.width;
  const boxHeight = ((y2 - y1) / 100) * page.height;
  const fit = Math.min(boxWidth / image.width, boxHeight / image.height);
  const width = image.width * fit;
  const height = image.height * fit;
  return {
    qr,
    signature: {
      x: (x1 / 100) * page.width + (boxWidth - width) / 2,
      y: (y1 / 100) * page.height + (boxHeight - height) / 2,
      width,
      height,
    },
  };
}

/** The box the signature sits in, in pixels of a page of this size. */
export function signatureRegion(
  page: { width: number; height: number },
  placement: Placement
): Box {
  const { x1, x2, y1, y2 } = placement.signature;
  return {
    x: (x1 / 100) * page.width,
    y: (y1 / 100) * page.height,
    width: ((x2 - x1) / 100) * page.width,
    height: ((y2 - y1) / 100) * page.height,
  };
}

/** The date as a signed plan prints it, "December 11, 2026", by the clock in Lagos. */
export function signedDateText(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(date);
}

/** What is printed under the signature, one line each, in this order. */
export function signatureLines(signed: {
  name: string;
  designation: string;
  /** The state as a line reads it, e.g. "Lagos State". */
  state: string;
  signedAt: Date;
}): string[] {
  return [
    signed.name.trim(),
    signed.designation.trim(),
    signed.state.trim(),
    signedDateText(signed.signedAt),
  ].filter((line) => line !== "");
}

export type SignatureTextLine = { text: string; y: number; bold: boolean };

/**
 * Where the lines under the signature go. They share one left edge and the block
 * sits in the middle of the signature's box; none is stretched. The size follows the
 * box (so a large sheet gets larger writing), and is reduced until the longest line
 * fits the box's width and the last line ends a little above the foot of the sheet,
 * so the writing never runs off the page or climbs over the signature. Only when the
 * box is so low that this would leave nothing readable is the block moved up.
 * `measure` is the width of a line at a size, in pixels.
 */
export function placeSignatureText(
  page: { width: number; height: number },
  region: Box,
  lines: string[],
  measure: (text: string, fontPx: number, bold: boolean) => number
): { x: number; fontPx: number; lines: SignatureTextLine[] } {
  const isBold = (index: number) => index === 0;
  const widest = (fontPx: number) =>
    Math.max(
      0,
      ...lines.map((text, index) => measure(text, fontPx, isBold(index)))
    );
  const LINE = 1.3;
  const GAP = 0.15;
  const margin = page.height * 0.03;
  const smallest = Math.max(1, page.height * 0.006);

  let fontPx = Math.max(1, region.height * 0.22);
  const natural = widest(fontPx);
  if (natural > region.width) fontPx = (fontPx * region.width) / natural;
  // What is left below the box, after the margin, decides the size too.
  const below = page.height - margin - (region.y + region.height);
  fontPx = Math.max(
    smallest,
    Math.min(fontPx, below / (GAP + lines.length * LINE))
  );

  const step = fontPx * LINE;
  const height = lines.length * step;
  const x = region.x + (region.width - widest(fontPx)) / 2;
  let top = region.y + region.height + fontPx * GAP;
  if (top + height > page.height - margin) {
    top = Math.max(0, page.height - margin - height);
  }
  return {
    x,
    fontPx,
    lines: lines.map((text, index) => ({
      text,
      y: top + index * step,
      bold: isBold(index),
    })),
  };
}

export type SignatureView = {
  id: string;
  officerId: string;
  officerName: string;
  name: string;
  designation: string;
  /** YYYY-MM-DD. */
  effectiveFrom: string;
  retired: boolean;
  /** True for the one that officer signs with today. */
  inUse: boolean;
  createdByName: string;
  /** A short-lived link to the picture. */
  imageUrl: string;
};

export type SignaturePage = {
  signatures: SignatureView[];
  /** Officers who hold the Surveyor General role. */
  signers: { id: string; name: string }[];
};

export type SignedView = {
  signedAt: string;
  signatoryName: string;
  verifyUrl: string;
  canDownload: boolean;
};

/** Everything the public page shows, and nothing else. */
export type PublicPlan = {
  planNumber: string | null;
  nameOnPlan: string;
  areaSqm: number;
  signedAt: string;
  signatoryName: string;
  /** Longitude and latitude, closed. */
  ring: [number, number][];
};
