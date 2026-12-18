/**
 * The name and plan number a survey plan carries in its title block. Pure.
 *
 * Two layouts are read, and nothing is guessed: a drawing that reads like neither
 * gives null and the officer types the value.
 *
 * 1. Wording: "PLAN SHEWING PROPERTY - SAID TO BELONG TO - <name> - BEING -
 *    <where it is>". The name is what sits between "BELONG TO" and "BEING".
 * 2. Position (the drawings the Office makes today): under the "PLAN NO" line the
 *    owner's name stands on a line of its own, in larger type than that line, one
 *    line for each owner. The plan number is what "PLAN NO" is followed by.
 *
 * Either way the words are copied as written.
 */

const LONGEST_NAME = 200;

/** Dashes, colons and spaces round the name are the plan's layout, not the name. */
const LAYOUT_EDGES = /^[\s\-–—:_]+|[\s\-–—:_]+$/g;

const TITLE =
  /(?:\bBELONG(?:S|ING)?\s+TO\b|\bPROPERTY\s+OF\b)(.{1,300}?)\bBEING\b/i;

/** Text read out of a drawing letter by letter ("H E N D O N") has lost its word breaks. */
function isLetterSpaced(text: string) {
  const words = text.split(/\s+/).filter(Boolean);
  const single = words.filter((w) => w.length === 1).length;
  return words.length >= 4 && single / words.length > 0.6;
}

export function nameFromDrawingText(text: string): string | null {
  const flat = text.replace(/\s+/g, " ");
  const found = TITLE.exec(flat);
  if (!found) return null;

  const name = found[1].replace(LAYOUT_EDGES, "").replace(/\s+/g, " ");
  if (name.length < 2 || name.length > LONGEST_NAME) return null;
  if (!/[A-Za-z]{2}/.test(name)) return null;
  if (isLetterSpaced(name)) return null;
  return name;
}

/** What a list or heading says while a plan has no name yet. */
export const NAME_NOT_READ = "Name not read yet";

/** A piece of text on the first page of a drawing, as the PDF positions it (y grows upwards). */
export type DrawingItem = {
  text: string;
  x: number;
  y: number;
  height: number;
};

type Line = { text: string; y: number; height: number };

/** Pieces whose baselines are within this many points sit on one line. */
const SAME_LINE = 2.5;
/** The name is looked for this share of the page height below the "PLAN NO" line. */
const NAME_WINDOW = 0.2;
/** A name is set in larger type than the "PLAN NO" line, by at least this factor. */
const LARGER = 1.05;
/** The next owner's line may be this many name heights below the one above it. */
const OWNER_GAP = 3;
const OWNER_JOINER = " & ";

function linesOf(items: DrawingItem[]): Line[] {
  const sorted = items
    .filter((item) => item.text.trim())
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: (Line & { parts: DrawingItem[] })[] = [];
  for (const item of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - item.y) <= SAME_LINE) {
      last.parts.push(item);
      last.height = Math.max(last.height, item.height);
    } else {
      lines.push({ text: "", y: item.y, height: item.height, parts: [item] });
    }
  }
  return lines.map(({ parts, y, height }) => ({
    text: parts
      .sort((a, b) => a.x - b.x)
      .map((part) => part.text.trim())
      .join(" ")
      .replace(/\s+/g, " "),
    y,
    height,
  }));
}

const PLAN_NO = /\bPLAN\s*NO\b\.?\s*[:.\-]?\s*(.*)$/i;

/** "LS / D / RG / LA 538" is written as "LS/D/RG/LA 538": no space round a slash. */
function tidyPlanNumber(text: string): string | null {
  const value = text
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ")
    .replace(LAYOUT_EDGES, "");
  if (value.length < 3 || value.length > 60) return null;
  if (!/^[A-Za-z]/.test(value) || !/\d/.test(value)) return null;
  return value;
}

/** A line that is a person's name: letters, spaces and the marks names carry, no digits. */
const NAME_LINE = /^[A-Za-z][A-Za-z .'\u2019,\-&]{1,118}$/;

/**
 * The plan number and the owners' names read from where they stand on the first
 * page. Each is null when the page does not show it plainly.
 */
export function titleBlockFromLayout(
  items: DrawingItem[],
  pageHeight: number
): { name: string | null; planNumber: string | null } {
  const lines = linesOf(items);
  const at = lines.findIndex((line) => PLAN_NO.test(line.text));
  if (at < 0) return { name: null, planNumber: null };

  const planLine = lines[at];
  const planNumber = tidyPlanNumber(PLAN_NO.exec(planLine.text)?.[1] ?? "");

  const owners: string[] = [];
  // Only the owners after the first have to follow close on the one above.
  let above: Line | null = null;
  for (const line of lines.slice(at + 1)) {
    if (planLine.y - line.y > pageHeight * NAME_WINDOW) break;
    const text = line.text.replace(LAYOUT_EDGES, "");
    const isName =
      line.height >= planLine.height * LARGER &&
      NAME_LINE.test(text) &&
      /[A-Za-z]{2}/.test(text) &&
      !isLetterSpaced(text);
    const near = !above || above.y - line.y <= line.height * OWNER_GAP;
    if (!isName || !near) break;
    owners.push(text);
    above = line;
  }
  const name = owners.join(OWNER_JOINER);
  return {
    name: name.length >= 2 && name.length <= LONGEST_NAME ? name : null,
    planNumber,
  };
}
