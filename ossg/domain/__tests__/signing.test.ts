import { describe, expect, it } from "vitest";
import { jpegPdf } from "../imagePdf";
import {
  imageKind,
  MAX_PIXELS,
  placeOnPage,
  placeSignatureText,
  renderScale,
  signatureLines,
  signatureRegion,
  signedDateText,
} from "../signing";

const placement = {
  qr: { xPct: 10, yPct: 25, sizePt: 85 },
  signature: { x1: 70, x2: 90, y1: 80, y2: 90 },
};

describe("signing", () => {
  it("knows an image by its first bytes", () => {
    expect(imageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("png");
    expect(imageKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(imageKind(new TextEncoder().encode("<svg>"))).toBeNull();
  });

  it("draws at 300 DPI, coarser only for a very large sheet", () => {
    expect(renderScale(595, 842)).toBeCloseTo(300 / 72);
    const scale = renderScale(2384, 3370); // A0
    expect(scale).toBeLessThan(300 / 72);
    expect(2384 * scale * 3370 * scale).toBeLessThanOrEqual(MAX_PIXELS + 1);
  });

  it("places the code and keeps the signature's shape inside its box", () => {
    const at = placeOnPage({ width: 1000, height: 2000 }, 2, placement, {
      width: 300,
      height: 100,
    });
    expect(at.qr).toEqual({ x: 100, y: 500, width: 170, height: 170 });
    // The box is 200 by 200: the width decides.
    expect(at.signature.width).toBeCloseTo(200);
    expect(at.signature.height).toBeCloseTo(200 / 3);
    expect(at.signature.x).toBeCloseTo(700);
    expect(at.signature.y).toBeCloseTo(1600 + (200 - 200 / 3) / 2);
  });

  it("keeps the code on the page", () => {
    const at = placeOnPage(
      { width: 200, height: 200 },
      1,
      { ...placement, qr: { xPct: 99, yPct: 99, sizePt: 85 } },
      { width: 1, height: 1 }
    );
    expect(at.qr).toEqual({ x: 115, y: 115, width: 85, height: 85 });
  });

  it("writes a PDF whose cross-reference points at its objects", () => {
    const pdf = Buffer.from(
      jpegPdf(
        new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
        { width: 10, height: 20 },
        { width: 595, height: 842 }
      )
    ).toString("latin1");
    const table = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(table, table + 4)).toBe("xref");
    const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].map((m) =>
      Number(m[1])
    );
    offsets.forEach((at, i) =>
      expect(pdf.slice(at, at + 7)).toBe(`${i + 1} 0 obj`)
    );
    expect(offsets).toHaveLength(5);
  });

  describe("the writing under the signature", () => {
    it("prints the date as 'December 11, 2026'", () => {
      expect(signedDateText(new Date("2026-12-11T10:00:00Z"))).toBe(
        "December 11, 2026"
      );
      expect(signedDateText(new Date("2026-01-05T08:00:00Z"))).toBe(
        "January 5, 2026"
      );
    });

    it("takes the date by the clock in Lagos, which is an hour ahead of UTC", () => {
      // 23:30 in UTC is 00:30 the next day in Lagos.
      expect(signedDateText(new Date("2026-12-11T23:30:00Z"))).toBe(
        "December 12, 2026"
      );
    });

    it("lists name, designation, state and date, in that order", () => {
      expect(
        signatureLines({
          name: " Surv. G. Adeyemi ",
          designation: "Surveyor-General",
          state: "Lagos State",
          signedAt: new Date("2026-12-11T10:00:00Z"),
        })
      ).toEqual([
        "Surv. G. Adeyemi",
        "Surveyor-General",
        "Lagos State",
        "December 11, 2026",
      ]);
    });

    it("leaves out a line that is empty rather than printing a gap", () => {
      expect(
        signatureLines({
          name: "G. Adeyemi",
          designation: "  ",
          state: "Lagos State",
          signedAt: new Date("2026-12-11T10:00:00Z"),
        })
      ).toHaveLength(3);
    });

    it("finds the signature's box on the page", () => {
      expect(signatureRegion({ width: 1000, height: 2000 }, placement)).toEqual(
        { x: 700, y: 1600, width: 200, height: 200 }
      );
    });

    /** Every letter 0.5 of the size wide; the name is no wider in bold. */
    const measure = (text: string, fontPx: number) =>
      text.length * fontPx * 0.5;
    const lines = [
      "G. Adeyemi",
      "Surveyor-General",
      "Lagos State",
      "December 11, 2026",
    ];

    it("makes the writing smaller until the longest line fits the box, and puts it under the box", () => {
      const region = { x: 700, y: 1600, width: 200, height: 200 };
      const at = placeSignatureText(
        { width: 1000, height: 2000 },
        region,
        lines,
        measure
      );
      // 0.22 of the box's height would be 44, but "December 11, 2026" (17 letters)
      // would then be 374 wide in a 200 box, so the size is cut to fit.
      expect(at.fontPx).toBeCloseTo((44 * 200) / 374);
      expect(at.x).toBeCloseTo(region.x); // the longest line fills the box
      expect(at.lines.map((l) => l.text)).toEqual(lines);
      expect(at.lines[0].y).toBeGreaterThan(region.y + region.height);
      const steps = at.lines.slice(1).map((l, i) => l.y - at.lines[i].y);
      for (const step of steps) expect(step).toBeCloseTo(at.fontPx * 1.3);
      expect(at.lines.map((l) => l.bold)).toEqual([true, false, false, false]);
    });

    it("writes larger on a larger sheet", () => {
      const small = placeSignatureText(
        { width: 1000, height: 2000 },
        { x: 0, y: 0, width: 1000, height: 100 },
        ["Ab"],
        measure
      );
      const large = placeSignatureText(
        { width: 4000, height: 8000 },
        { x: 0, y: 0, width: 4000, height: 400 },
        ["Ab"],
        measure
      );
      expect(large.fontPx).toBeCloseTo(small.fontPx * 4);
    });

    it("centres a block that is narrower than the box", () => {
      const region = { x: 0, y: 0, width: 1000, height: 100 };
      const at = placeSignatureText(
        { width: 1000, height: 1000 },
        region,
        ["Ab", "Cd"],
        measure
      );
      const width = 2 * at.fontPx * 0.5;
      expect(at.x).toBeCloseTo((1000 - width) / 2);
    });

    it("writes smaller, not over the signature, when little room is left below the box", () => {
      const page = { width: 1000, height: 2000 };
      // 140 left below the box, less the 3% margin (60): 80 for four lines.
      const region = { x: 700, y: 1700, width: 200, height: 160 };
      const at = placeSignatureText(page, region, lines, measure);
      expect(at.fontPx).toBeLessThan(0.22 * 160);
      expect(at.lines[0].y).toBeGreaterThanOrEqual(region.y + region.height);
      const last = at.lines[at.lines.length - 1];
      expect(last.y + at.fontPx).toBeLessThanOrEqual(page.height * 0.97 + 0.01);
    });

    it("moves the block up, over the box, only when the box is at the very foot of the page", () => {
      const page = { width: 1000, height: 2000 };
      const region = { x: 700, y: 1900, width: 200, height: 100 };
      const at = placeSignatureText(page, region, lines, measure);
      const last = at.lines[at.lines.length - 1];
      expect(last.y + at.fontPx).toBeLessThanOrEqual(page.height);
      expect(at.lines[0].y).toBeGreaterThanOrEqual(0);
    });
  });
});
