import { describe, expect, it } from "vitest";
import { jpegPdf } from "../imagePdf";
import { imageKind, MAX_PIXELS, placeOnPage, renderScale } from "../signing";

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
});
