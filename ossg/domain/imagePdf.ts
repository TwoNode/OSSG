/** A one-page PDF that is nothing but a JPEG: the form a signed plan takes. Pure. */

export function jpegPdf(
  jpeg: Uint8Array,
  pixels: { width: number; height: number },
  points: { width: number; height: number }
): Uint8Array {
  const text = new TextEncoder();
  const width = points.width.toFixed(2);
  const height = points.height.toFixed(2);
  const draw = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q`;

  const objects: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`,
    ],
    [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${pixels.width} /Height ${pixels.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ],
  ];

  const parts: Uint8Array[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? text.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };

  add("%PDF-1.4\n");
  const offsets = objects.map((body, i) => {
    const at = length;
    add(`${i + 1} 0 obj\n`);
    body.forEach(add);
    add("\nendobj\n");
    return at;
  });
  const table = length;
  const entries = offsets
    .map((at) => `${String(at).padStart(10, "0")} 00000 n \n`)
    .join("");
  add(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`
  );

  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
