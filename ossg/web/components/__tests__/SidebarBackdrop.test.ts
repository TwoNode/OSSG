import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SidebarBackdrop } from "../SidebarBackdrop";

describe("the layer behind the phone drawer", () => {
  const markup = renderToStaticMarkup(
    createElement(SidebarBackdrop, { onClose: () => {} })
  );

  it("is left off paper, so a saved open drawer cannot blank a printed sheet", () => {
    // A printed page is narrower than `lg`, so `lg:hidden` alone does not hide it.
    expect(markup).toContain("print:hidden");
  });

  it("is still hidden on desktop widths", () => {
    expect(markup).toContain("lg:hidden");
  });
});
