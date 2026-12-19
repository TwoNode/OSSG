"use client";

/** One kind of file: its versions, newest first, and a place to upload another. */
import { Button } from "@/ossg/host/web/ui";
import type { FileRule } from "@/ossg/domain/documents";

export type SlotFile = {
  id: string;
  version: number;
  fileName: string;
  sizeBytes: number;
  uploadedByName: string;
};

const size = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function FileSlot({
  title,
  rule,
  files,
  onPick,
  onDownload,
  onView,
  uploadLabel,
  disabled,
  busy,
}: {
  title: string;
  rule: FileRule;
  files: SlotFile[];
  /** Left out when this officer may not upload. */
  onPick?: (file: File) => void;
  onDownload: (fileId: string) => void;
  /** When given, each file shows "View PDF" (it opens on this page) in place of "Download". */
  onView?: (fileId: string, fileName: string) => void;
  /** Read out for the file input; defaults to "Upload <title>". */
  uploadLabel?: string;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <div>
      <p className="text-sm font-medium">{title}</p>
      {files.length === 0 ? (
        <p className="text-sm text-muted-foreground">Not uploaded.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border rounded-md border border-border text-sm">
          {files.map((f, i) => (
            <li
              key={f.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
            >
              <span className="min-w-0">
                <span
                  className={`block break-all ${i ? "text-muted-foreground" : "font-medium"}`}
                >
                  {f.fileName}
                </span>
                <span className="text-xs text-muted-foreground">
                  Version {f.version} · {size(f.sizeBytes)} · {f.uploadedByName}
                </span>
              </span>
              {onView ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onView(f.id, f.fileName)}
                >
                  View PDF
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDownload(f.id)}
                >
                  Download
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {onPick && (
        <label className="mt-2 block text-xs text-muted-foreground">
          {files.length ? "Replace with a new version" : "Upload"}
          <input
            type="file"
            aria-label={uploadLabel ?? `Upload ${title}`}
            accept={rule.extensions.map((e) => `.${e}`).join(",")}
            disabled={disabled}
            className="mt-1 block max-w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:font-medium file:text-foreground"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onPick(file);
            }}
          />
        </label>
      )}
      {busy && (
        <p role="status" className="mt-1 text-xs">
          Uploading and checking…
        </p>
      )}
    </div>
  );
}
