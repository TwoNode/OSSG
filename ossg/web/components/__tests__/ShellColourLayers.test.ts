import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeaderColourLayers, RailColourLayers } from "../ShellColourLayers";

const css = readFileSync(
  path.join(__dirname, "..", "..", "shell-colours.css"),
  "utf8"
);

describe.each([
  ["the sidebar", RailColourLayers, "rail"],
  ["the top bar", HeaderColourLayers, "head"],
])("the colour loop behind %s", (_name, Layers, part) => {
  const markup = renderToStaticMarkup(createElement(Layers));

  it("is hidden from screen readers, as it carries no text", () => {
    expect(markup).toContain('aria-hidden="true"');
  });

  it("paints Option 1 and Option 2, one over the other", () => {
    expect(markup).toContain(`ossg-${part}-1`);
    expect(markup).toContain(`ossg-${part}-2`);
  });

  it("moves only the second paint, so the first is always there to fade back to", () => {
    const first = markup.match(new RegExp(`<div[^>]*ossg-${part}-1[^>]*>`))![0];
    const second = markup.match(
      new RegExp(`<div[^>]*ossg-${part}-2[^>]*>`)
    )![0];
    expect(first).not.toContain("ossg-loop");
    expect(second).toContain("ossg-loop");
  });
});

describe("the colour loop's stylesheet", () => {
  it("runs on and on, from Option 1 to Option 2 and back", () => {
    expect(css).toMatch(/animation:\s*ossg-loop[^;]*\binfinite\b/);
    const keyframes = css.match(/@keyframes ossg-loop\s*{([\s\S]*?)\n}\n/)![1];
    const opacityAt = (stop: string) =>
      keyframes.match(
        new RegExp(`${stop}%\\s*{\\s*opacity:\\s*([\\d.]+)`)
      )?.[1];
    // Option 1 at both ends, Option 2 in the middle, each held for a moment.
    expect(opacityAt("0")).toBe("0");
    expect(opacityAt("40")).toBe("1");
    expect(opacityAt("50")).toBe("1");
    expect(opacityAt("90")).toBe("0");
    expect(opacityAt("100")).toBe("0");
  });

  it("stands still on Option 1 for someone who asked for less motion", () => {
    const rule = css.match(
      /@media \(prefers-reduced-motion: reduce\)\s*{([\s\S]*?)\n}\n/
    )![1];
    expect(rule).toContain(".ossg-loop");
    expect(rule).toContain("animation: none");
    expect(rule).toContain("opacity: 0");
  });

  it("keeps each paint behind the content of the bar it sits in", () => {
    expect(css).toMatch(/\.ossg-layer\s*{[^}]*z-index:\s*-1/);
  });
});
