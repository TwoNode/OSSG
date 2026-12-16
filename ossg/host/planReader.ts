/**
 * HOST ADAPTER: the AI service that reads drawings and pasted text. Used by
 * Revocation only, and everything it returns is checked by an officer. See
 * ossg/README.md "Dependencies on the host".
 */
const key = () => process.env.OPENAI_API_KEY;

/** One JSON answer from the model, or null when it cannot be asked or fails. */
async function askModel(system: string, user: string): Promise<any | null> {
  if (!key()) return null;
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key()}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user.slice(0, 25_000) },
        ],
        response_format: { type: "json_object" },
        temperature: 0,
        max_tokens: 4000,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) return null;
    const body = await response.json();
    return JSON.parse(body.choices[0].message.content);
  } catch {
    return null;
  }
}

const NUMBER_PROMPT = `You read a survey plan number from text copied out of a survey drawing.
Return only JSON: {"planNumber":"..."}. Copy it exactly as written (for example LA/D/SN/IKJ/1/3/1 or LS/1234/2020). Use "" if there is none. Never make a value up.`;

/** The plan number written on a drawing's text, or null if it cannot tell. */
export async function aiPlanNumber(pdfText: string): Promise<string | null> {
  const read = await askModel(NUMBER_PROMPT, pdfText);
  const value =
    typeof read?.planNumber === "string" ? read.planNumber.trim() : "";
  return value || null;
}

const PROMPT = `You read pillar (beacon) numbers and coordinates from text copied out of a survey drawing.
Return only JSON: {"rows":[{"pillar":"...","easting":"...","northing":"..."}]}, one row for each corner, in order round the parcel.
Copy the numbers exactly as written. Use "" for a pillar number you cannot find. Never make a value up.`;

/** What the model says the table is; unchecked. Null when it cannot be asked. */
export async function aiPillarRows(
  text: string
): Promise<{ pillar: string; easting: string; northing: string }[] | null> {
  const rows = (await askModel(PROMPT, text))?.rows;
  return Array.isArray(rows) ? rows : null;
}
