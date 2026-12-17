/**
 * The product name Surfboard is never written where a person reads it: pages,
 * headings, messages, notifications, emails. It stays in code (identifiers, import
 * paths, page and API addresses, enum values). This fails when it appears anywhere
 * else in the module's source. See ossg/docs/platform.md "Words on the screen".
 */
import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

function filesIn(dir: string): string[] {
  return readdirSync(path.join(root, dir)).flatMap((name) => {
    const file = path.posix.join(dir, name);
    if (name === "node_modules" || name === "generated" || name === "__tests__")
      return [];
    return statSync(path.join(root, file)).isDirectory()
      ? filesIn(file)
      : /\.(ts|tsx)$/.test(name)
        ? [file]
        : [];
  });
}

/** What may name the product: code, addresses and values, not words. */
const CODE_USES = [
  /@\/ossg\/host\/surfboard\w*/g, // an import path
  /\.\/surfboard\w*/g, // a relative import
  /\/surfboard[\w/-]*/g, // a page or API address
  /surfboard-clearance/g,
  /\b[Ss]urfboard[A-Z]\w*/g, // surfboardPlanId, SurfboardPlanRow
  /\b\w*[a-z]Surfboard\w*/g, // callSurfboard, linkSurfboardPlan
  /\bSURFBOARD\w*/g, // an enum value, CALLS_SURFBOARD
  /\w*_SURFBOARD\w*/g,
];

const withoutComments = (code: string) =>
  code
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

/** The lines where the word is left once code uses are taken out. */
function wordsInDisplay(file: string) {
  const found: string[] = [];
  withoutComments(readFileSync(path.join(root, file), "utf8"))
    .split("\n")
    .forEach((line, i) => {
      const rest = CODE_USES.reduce((l, use) => l.replace(use, " "), line);
      if (/surfboard/i.test(rest))
        found.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  return found;
}

describe("words on the screen", () => {
  it("never name Surfboard", () => {
    const offenders = ["ossg/domain", "ossg/server", "ossg/web", "ossg/host"]
      .flatMap(filesIn)
      .flatMap(wordsInDisplay);
    expect(offenders).toEqual([]);
  });

  it("does catch the word when it is written as text", () => {
    // The check itself: these are the shapes the real mistakes take.
    const bad = [
      'const a = "Answer it on Surfboard.";',
      "<p>Applications sent through Surfboard</p>",
      "`${n} plans linked in Surfboard.`",
    ];
    for (const line of bad) {
      const rest = CODE_USES.reduce((l, use) => l.replace(use, " "), line);
      expect(/surfboard/i.test(rest)).toBe(true);
    }
    const fine = [
      'import { x } from "@/ossg/host/surfboardClient";',
      'href="/ossg/clearance-applications/map"',
      'ossgFetch<MapShape[]>("/surfboard-clearance/map")',
      "plan.surfboardPlanId",
      'source: "SURFBOARD",',
      "await callSurfboard<Wire[]>(",
      "export async function linkSurfboardPlan(",
    ];
    for (const line of fine) {
      const rest = CODE_USES.reduce((l, use) => l.replace(use, " "), line);
      expect(/surfboard/i.test(rest)).toBe(false);
    }
  });
});
