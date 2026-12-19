/** The files a plan carries, and what is accepted for each. Pure. */

export const DOCUMENT_KINDS = ["PDF", "CAD"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

export type FileRule = {
  label: string;
  extensions: string[];
  contentType: string;
  /** Where the content type depends on the extension. */
  contentTypes?: Record<string, string>;
  /** The first bytes a real file of this kind starts with; none means unchecked. */
  starts: Record<string, string>;
  maxBytes: number;
};

export const DOCUMENT_RULES: Record<DocumentKind, FileRule> = {
  PDF: {
    label: "PDF drawing",
    extensions: ["pdf"],
    contentType: "application/pdf",
    starts: { pdf: "%PDF" },
    maxBytes: MAX_DOCUMENT_BYTES,
  },
  CAD: {
    label: "CAD file",
    extensions: ["dwg", "dxf"],
    contentType: "application/octet-stream",
    starts: { dwg: "AC10" },
    maxBytes: MAX_DOCUMENT_BYTES,
  },
};

/** The payment receipt of a direct Clearance: kept, never read. */
export const RECEIPT_RULE: FileRule = {
  label: "receipt",
  extensions: ["pdf", "png", "jpg", "jpeg"],
  contentType: "application/pdf",
  contentTypes: {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
  },
  starts: {
    pdf: "%PDF",
    png: "\x89PNG",
    jpg: "\xFF\xD8\xFF",
    jpeg: "\xFF\xD8\xFF",
  },
  maxBytes: 10 * 1024 * 1024,
};

export const extensionOf = (fileName: string) =>
  fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";

export const contentTypeOf = (rule: FileRule, fileName: string) =>
  rule.contentTypes?.[extensionOf(fileName)] ?? rule.contentType;

/** Why a file cannot be taken, from its name and size; null when it can. */
export function ruleProblem(
  rule: FileRule,
  fileName: string,
  size: number
): string | null {
  if (!rule.extensions.includes(extensionOf(fileName))) {
    const list = rule.extensions.map((e) => `.${e}`).join(" or ");
    return `The ${rule.label} must be a ${list} file.`;
  }
  if (size <= 0) return "The file is empty.";
  if (size > rule.maxBytes) {
    return `The file is larger than ${rule.maxBytes / 1024 / 1024} MB.`;
  }
  return null;
}

/** Whether the file\u2019s first bytes are those of the kind its name claims. */
export function ruleMatches(
  rule: FileRule,
  fileName: string,
  bytes: Uint8Array
): boolean {
  const start = rule.starts[extensionOf(fileName)];
  return !start || [...start].every((ch, i) => bytes[i] === ch.charCodeAt(0));
}

export const fileProblem = (
  kind: DocumentKind,
  fileName: string,
  size: number
) => ruleProblem(DOCUMENT_RULES[kind], fileName, size);

export const contentMatches = (
  kind: DocumentKind,
  fileName: string,
  bytes: Uint8Array
) => ruleMatches(DOCUMENT_RULES[kind], fileName, bytes);

export type DocumentView = {
  id: string;
  kind: DocumentKind;
  version: number;
  fileName: string;
  sizeBytes: number;
  uploadedByName: string;
  createdAt: string;
};

/**
 * Only the newest file of each kind. The list is newest first within a kind
 * (the order the case screen reads it in), so the first of a kind is the one
 * kept. The Surveyor General signs what is current, not the trail of earlier
 * uploads.
 */
export function latestOfEachKind<T extends { kind: string }>(
  documents: T[]
): T[] {
  const seen = new Set<string>();
  return documents.filter((d) => {
    if (seen.has(d.kind)) return false;
    seen.add(d.kind);
    return true;
  });
}
