"use client";

import { Button } from "@/ossg/host/web/ui";
import { useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { Notice, Panel } from "@/ossg/web/components/ui";
import type {
  OssgSettingKey,
  OssgSettingValue,
  SettingView,
} from "@/ossg/domain/settings";

/**
 * One setting: a draft of its value, saved as a new version. Saving fails if
 * someone else saved in between, so nobody is overwritten unseen.
 */
export function SettingPanel<K extends OssgSettingKey>({
  row,
  description,
  confirmable,
  onSaved,
  children,
}: {
  row: SettingView<K>;
  description?: string;
  /** The starting value may be saved as it is, to say it has been checked. */
  confirmable?: boolean;
  onSaved: () => Promise<unknown>;
  children: (
    draft: OssgSettingValue<K>,
    setDraft: (next: OssgSettingValue<K>) => void
  ) => React.ReactNode;
}) {
  const [draft, setDraft] = useState(row.value);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string }>();
  // A newly saved version replaces the draft; the message about the save stays.
  const [version, setVersion] = useState(row.version);
  if (version !== row.version) {
    setVersion(row.version);
    setDraft(row.value);
  }
  const changed = JSON.stringify(draft) !== JSON.stringify(row.value);
  const confirming = confirmable && row.version === 0 && !changed;

  const save = async () => {
    setBusy(true);
    setStatus(undefined);
    try {
      await ossgFetch(`/settings/${row.key}`, {
        method: "PUT",
        body: { value: draft, expectedVersion: row.version },
      });
      await onSaved();
      setStatus({ ok: true, text: "Saved." });
    } catch (e) {
      setStatus({ ok: false, text: errorText(e) });
    }
    setBusy(false);
  };

  return (
    <Panel title={row.label} description={description}>
      {status && (
        <Notice tone={status.ok ? "success" : "error"}>{status.text}</Notice>
      )}
      {children(draft, (next) => {
        setStatus(undefined);
        setDraft(next);
      })}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {row.updatedAt
            ? `Changed ${new Date(row.updatedAt).toLocaleString()} by ${row.updatedBy}`
            : "Starting value"}
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!changed || busy}
            onClick={() => setDraft(row.value)}
          >
            Undo
          </Button>
          <Button
            size="sm"
            disabled={(!changed && !confirming) || busy}
            onClick={save}
          >
            {busy ? "Saving…" : confirming ? "Confirm" : "Save"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
