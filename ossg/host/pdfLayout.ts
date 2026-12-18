/**
 * HOST ADAPTER: the text of a PDF's first page with where each piece stands, so
 * the title block can be read by position (the owner's name sits under the PLAN NO
 * line). pdfjs only; no canvas. See ossg/README.md "Dependencies on the host".
 */
import type { DrawingItem } from "@/ossg/domain/planName";

export async function firstPageLayout(
  pdf: Buffer
): Promise<{ height: number; items: DrawingItem[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Imported so that it is in the deployed bundle; pdfjs reads it from here.
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  // pdfjs takes over the memory it is given, so it gets a copy.
  const document = await pdfjs.getDocument({
    data: new Uint8Array(pdf),
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  try {
    const page = await document.getPage(1);
    const { height } = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = (content.items as unknown[])
      .map(
        (raw) => raw as { str?: string; transform: number[]; height: number }
      )
      .filter((piece) => piece.str?.trim())
      .map((piece) => ({
        text: piece.str as string,
        x: piece.transform[4],
        y: piece.transform[5],
        height: piece.height,
      }));
    return { height, items };
  } finally {
    await document.destroy();
  }
}
