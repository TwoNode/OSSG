import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FileSlot } from "../FileSlot";
import { PdfViewerDialog } from "../PdfViewerDialog";
import { DOCUMENT_RULES } from "@/ossg/domain/documents";

const noop = () => {};

describe("a drawing opened on the page", () => {
  const view = {
    title: "LS/D/RG/LA 538 drawing",
    src: "https://storage.test/plan.pdf?signed",
    onDownload: noop,
  };
  const markup = renderToStaticMarkup(
    createElement(PdfViewerDialog, { view, onClose: noop })
  );

  it("is a dialog named for the drawing, over the page and off paper", () => {
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).toContain('aria-label="LS/D/RG/LA 538 drawing"');
    expect(markup).toContain("fixed inset-0");
    expect(markup).toContain("print:hidden");
  });

  it("shows the drawing in a frame, a whole page to start with", () => {
    expect(markup).toContain(
      'src="https://storage.test/plan.pdf?signed#view=Fit&amp;zoom=page-fit"'
    );
  });

  it("has Close, and Download only when it can save the file", () => {
    expect(markup).toContain(">Close<");
    expect(markup).toContain(">Download<");
    const without = renderToStaticMarkup(
      createElement(PdfViewerDialog, {
        view: { title: view.title, src: view.src },
        onClose: noop,
      })
    );
    expect(without).not.toContain(">Download<");
  });
});

describe("a list of files", () => {
  const files = [
    {
      id: "f1",
      version: 2,
      fileName: "plan.pdf",
      sizeBytes: 2048,
      uploadedByName: "Ada",
    },
  ];
  const slot = (onView?: () => void) =>
    renderToStaticMarkup(
      createElement(FileSlot, {
        title: "PDF drawing",
        rule: DOCUMENT_RULES.PDF,
        files,
        onDownload: noop,
        onView,
      })
    );

  it("says View PDF in place of Download when files open on the page", () => {
    expect(slot(noop)).toContain(">View PDF<");
    expect(slot(noop)).not.toContain(">Download<");
  });

  it("keeps Download for files that cannot be shown, such as CAD", () => {
    expect(slot()).toContain(">Download<");
    expect(slot()).not.toContain("View PDF");
  });
});
