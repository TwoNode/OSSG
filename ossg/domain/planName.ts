/**
 * The name a survey plan carries in its title block. Pure.
 *
 * A Lagos plan reads: "PLAN SHEWING PROPERTY - SAID TO BELONG TO - <name> -
 * BEING - <where it is>". The name is what sits between "BELONG TO" and "BEING",
 * copied as written. A drawing that does not read like that gives null and the
 * officer types the name: nothing is guessed.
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
