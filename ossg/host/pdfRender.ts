/**
 * HOST ADAPTER: draws a PDF page on the server. It reads pdfjs’s standard fonts
 * from the host’s public/pdfjs folder, and next.config.mjs must name that folder
 * for the route that signs. See ossg/README.md "Dependencies on the host".
 */
import path from "node:path";

type CanvasLib = typeof import("@napi-rs/canvas");

const fonts = `${path.join(process.cwd(), "public", "pdfjs", "standard_fonts")}${path.sep}`;

async function load() {
  const lib = await import("@napi-rs/canvas");
  // pdfjs draws with these three, and they must be this canvas package’s own.
  // Set every time: reading a drawing’s text first leaves pdfjs’s own stand-ins,
  // and a path made with those is refused.
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.DOMMatrix = lib.DOMMatrix;
  scope.Path2D = lib.Path2D;
  scope.ImageData = lib.ImageData;
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Imported so that it is in the deployed bundle; pdfjs reads it from here.
  scope.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  return { lib, pdfjs };
}

function canvasFactory(lib: CanvasLib) {
  type Target = { canvas: { width: number; height: number } };
  return class {
    create(width: number, height: number) {
      const canvas = lib.createCanvas(width, height);
      return { canvas, context: canvas.getContext("2d") };
    }
    reset(target: Target, width: number, height: number) {
      target.canvas.width = width;
      target.canvas.height = height;
    }
    destroy(target: Target) {
      target.canvas.width = 0;
      target.canvas.height = 0;
    }
  };
}

export type RenderedPage = {
  canvas: import("@napi-rs/canvas").Canvas;
  /** The page’s size in PDF points. */
  widthPt: number;
  heightPt: number;
  pxPerPt: number;
};

/**
 * The only page of a PDF on a white canvas, or the number of pages when it has
 * more than one.
 */
export async function renderOnlyPage(
  bytes: Uint8Array,
  scaleFor: (widthPt: number, heightPt: number) => number
): Promise<RenderedPage | { pages: number }> {
  const { lib, pdfjs } = await load();
  const doc = await pdfjs.getDocument({
    // pdfjs takes ownership of the buffer it is given.
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    standardFontDataUrl: fonts,
    CanvasFactory: canvasFactory(lib),
  } as never).promise;
  try {
    if (doc.numPages !== 1) return { pages: doc.numPages };
    const page = await doc.getPage(1);
    const { width, height } = page.getViewport({ scale: 1 });
    const pxPerPt = scaleFor(width, height);
    const viewport = page.getViewport({ scale: pxPerPt });
    const canvas = lib.createCanvas(
      Math.round(viewport.width),
      Math.round(viewport.height)
    );
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport } as never).promise;
    return { canvas, widthPt: width, heightPt: height, pxPerPt };
  } finally {
    await doc.destroy();
  }
}
