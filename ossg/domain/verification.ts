/** Judging a drawing against the plan\u2019s numbers. Pure. */

/** Too little text to be a drawing made by CAD: most likely a scan. */
export const MIN_READABLE = 20;

const squash = (text: string) => text.replace(/\s+/g, "").toUpperCase();

export const hasReadableText = (text: string) =>
  squash(text).length >= MIN_READABLE;

/** The numbers that should be written on the drawing and are not. */
export function missingNumbers(
  text: string,
  planNumber: string | null,
  pillarLabels: string[]
): string[] {
  const found = squash(text);
  const missing = [...new Set(pillarLabels)].filter(
    (label) => !found.includes(squash(label))
  );
  return [
    ...(planNumber && !found.includes(squash(planNumber))
      ? [`The plan number ${planNumber} is not on the drawing.`]
      : []),
    ...(missing.length
      ? [`Pillar numbers not on the drawing: ${missing.join(", ")}.`]
      : []),
  ];
}
