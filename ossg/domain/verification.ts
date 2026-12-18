/** Judging a drawing against the plan\u2019s numbers. Pure. */

/** Too little text to be a drawing made by CAD: most likely a scan. */
export const MIN_READABLE = 20;

const squash = (text: string) => text.replace(/\s+/g, "").toUpperCase();

export const hasReadableText = (text: string) =>
  squash(text).length >= MIN_READABLE;

const QUOTE = `["'\u2018\u2019\u201c\u201d]`;

/**
 * Drawings often write a pillar with its first letters left off and say so in a
 * note: ALL "SN" PILLARS ARE PREFIXED "PB" (PBSN0012 is then written SN0012).
 * Quotes may be single, doubled or curly.
 */
const PREFIX_NOTE = new RegExp(
  `ALL\\s*${QUOTE}{1,2}\\s*([A-Z]{1,4})\\s*${QUOTE}{1,2}\\s*PILLARS?\\s+(?:ARE|IS)\\s+PREFIXED(?:\\s+WITH)?\\s*${QUOTE}{1,2}\\s*([A-Z]{1,4})\\s*${QUOTE}{1,2}`,
  "gi"
);

/** The notes on a drawing that say what a short pillar number stands for. */
export function prefixNotes(text: string): { short: string; lead: string }[] {
  return [...text.replace(/\s+/g, " ").matchAll(PREFIX_NOTE)].map((m) => ({
    short: m[1].toUpperCase(),
    lead: m[2].toUpperCase(),
  }));
}

/**
 * The numbers that should be written on the drawing and are not. A pillar may be
 * written in full, or short when a note on the drawing says what it is prefixed
 * with: only then is the short form accepted. No plan number (null) means none is
 * checked.
 */
export function missingNumbers(
  text: string,
  planNumber: string | null,
  pillarLabels: string[]
): string[] {
  const found = squash(text);
  const notes = prefixNotes(text);
  const written = (label: string) => {
    const full = squash(label);
    return (
      found.includes(full) ||
      notes.some(
        ({ short, lead }) =>
          full.startsWith(lead + short) &&
          found.includes(full.slice(lead.length))
      )
    );
  };
  const missing = [...new Set(pillarLabels)].filter((label) => !written(label));
  return [
    ...(planNumber && !found.includes(squash(planNumber))
      ? [`The plan number ${planNumber} is not on the drawing.`]
      : []),
    ...(missing.length
      ? [`Pillar numbers not on the drawing: ${missing.join(", ")}.`]
      : []),
  ];
}
