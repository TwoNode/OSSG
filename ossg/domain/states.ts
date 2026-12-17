/**
 * The states of Nigeria, each with the name its address uses ("lagos" in
 * lagos.surveyorgeneral.org), and which of them the Office has taken on. Pure.
 * A state is stored only after it is found here; anything else is refused.
 */

export type NigerianState = { name: string; slug: string };

/** The 36 states and the Federal Capital Territory. A slug is also a web address label. */
export const NIGERIAN_STATES: readonly NigerianState[] = [
  { name: "Abia", slug: "abia" },
  { name: "Adamawa", slug: "adamawa" },
  { name: "Akwa Ibom", slug: "akwa-ibom" },
  { name: "Anambra", slug: "anambra" },
  { name: "Bauchi", slug: "bauchi" },
  { name: "Bayelsa", slug: "bayelsa" },
  { name: "Benue", slug: "benue" },
  { name: "Borno", slug: "borno" },
  { name: "Cross River", slug: "cross-river" },
  { name: "Delta", slug: "delta" },
  { name: "Ebonyi", slug: "ebonyi" },
  { name: "Edo", slug: "edo" },
  { name: "Ekiti", slug: "ekiti" },
  { name: "Enugu", slug: "enugu" },
  { name: "Federal Capital Territory", slug: "fct" },
  { name: "Gombe", slug: "gombe" },
  { name: "Imo", slug: "imo" },
  { name: "Jigawa", slug: "jigawa" },
  { name: "Kaduna", slug: "kaduna" },
  { name: "Kano", slug: "kano" },
  { name: "Katsina", slug: "katsina" },
  { name: "Kebbi", slug: "kebbi" },
  { name: "Kogi", slug: "kogi" },
  { name: "Kwara", slug: "kwara" },
  { name: "Lagos", slug: "lagos" },
  { name: "Nasarawa", slug: "nasarawa" },
  { name: "Niger", slug: "niger" },
  { name: "Ogun", slug: "ogun" },
  { name: "Ondo", slug: "ondo" },
  { name: "Osun", slug: "osun" },
  { name: "Oyo", slug: "oyo" },
  { name: "Plateau", slug: "plateau" },
  { name: "Rivers", slug: "rivers" },
  { name: "Sokoto", slug: "sokoto" },
  { name: "Taraba", slug: "taraba" },
  { name: "Yobe", slug: "yobe" },
  { name: "Zamfara", slug: "zamfara" },
];

const clean = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");

/** A state, found by its slug or its name ("Akwa Ibom", "akwa-ibom"), or null if it is not one. */
export function findState(
  input: string | null | undefined
): NigerianState | null {
  if (!input) return null;
  const wanted = clean(input);
  if (wanted === "") return null;
  return (
    NIGERIAN_STATES.find(
      (state) => state.slug === wanted || clean(state.name) === wanted
    ) ?? null
  );
}

/**
 * The states the Office has taken on, from a comma-separated list ("lagos,ogun").
 * Each is checked against the states of Nigeria first; what is not one is left out
 * and reported, so a typo cannot open an address. A repeated state counts once.
 */
export function parseOnboarded(raw: string | null | undefined): {
  states: NigerianState[];
  invalid: string[];
} {
  const states: NigerianState[] = [];
  const invalid: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    if (part.trim() === "") continue;
    const state = findState(part);
    if (!state) invalid.push(part.trim());
    else if (!states.includes(state)) states.push(state);
  }
  return { states, invalid };
}
