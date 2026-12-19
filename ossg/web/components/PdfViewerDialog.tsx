"use client";

/**
 * A drawing opened on top of the page instead of in a new tab. The browser's
 * own PDF viewer fills the frame, so the officer can page, zoom, search, print
 * and save from its toolbar; the page is fitted to the frame when it opens.
 */
import { useEffect, useRef } from "react";
import { Button } from "@/ossg/host/web/ui";

export type PdfView = {
  title: string;
  /** A link that shows the file in the browser (an inline link). */
  src: string;
  /** Saves the file; left out when it cannot be offered. */
  onDownload?: () => void;
};

export function PdfViewerDialog({
  view,
  onClose,
}: {
  view: PdfView;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-6 print:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={view.title}
        className="flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <p className="min-w-0 flex-1 break-all text-sm font-semibold">
            {view.title}
          </p>
          {view.onDownload && (
            <Button size="sm" variant="outline" onClick={view.onDownload}>
              Download
            </Button>
          )}
          <Button ref={close} size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        <iframe
          title={view.title}
          // "Fit" is the whole page in the frame; the viewer's toolbar changes it.
          src={`${view.src}#view=Fit&zoom=page-fit`}
          className="min-h-0 w-full flex-1 bg-white"
        />
      </div>
    </div>
  );
}
