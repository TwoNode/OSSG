"use client";

import { Button, Card } from "@/ossg/host/web/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice, PageHeading } from "@/ossg/web/components/ui";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { AREA_LEVELS, areaPath, type AreaRow } from "@/ossg/domain/areas";

const PAGE = 50;
const LEVEL_LABEL = { STATE: "State", LGA: "LGA", LCDA: "LCDA", WARD: "Ward" };

export default function AreasScreen() {
  const [data, setData] = useState<{ areas: AreaRow[]; states: string[] }>();
  const [state, setState] = useState<string>(OSSG_CONFIG.homeState);
  const [level, setLevel] = useState<AreaRow["level"]>("LGA");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string }>();

  const load = useCallback(
    () =>
      ossgFetch<{ areas: AreaRow[]; states: string[] }>("/areas")
        .then(setData)
        .catch((e) => setStatus({ ok: false, text: errorText(e) })),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const byId = useMemo(
    () => new Map((data?.areas ?? []).map((a) => [a.id, a])),
    [data]
  );
  const rows = (data?.areas ?? [])
    .filter((a) => a.level === level)
    .map((a) => ({ ...a, path: areaPath(a, byId) }))
    .filter((a) => a.path.toLowerCase().includes(search.toLowerCase()));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));

  const sync = async () => {
    setBusy(true);
    setStatus(undefined);
    try {
      const { added } = await ossgFetch<{ added: number }>("/areas/sync", {
        method: "POST",
        body: { state },
      });
      setStatus({ ok: true, text: `${added} areas added.` });
      await load();
    } catch (e) {
      setStatus({ ok: false, text: errorText(e) });
    }
    setBusy(false);
  };

  const save = async (area: AreaRow, value: string) => {
    const next = value.trim().toUpperCase() || null;
    if (next === area.abbreviation) return;
    setStatus(undefined);
    try {
      await ossgFetch(`/areas/${area.id}`, {
        method: "PATCH",
        body: { abbreviation: next },
      });
      setStatus({ ok: true, text: `${area.name} saved.` });
    } catch (e) {
      setStatus({ ok: false, text: errorText(e) });
    }
    await load();
  };

  return (
    <div>
      <PageHeading
        title="Areas and abbreviations"
        description="Areas come from the state's boundary layer. Plan numbers print the LCDA's abbreviation when it has one, and the LGA's when it has not. The state and every LGA need one; an LCDA or ward does not."
        action={
          <div className="flex gap-2">
            <select
              className={fieldClass}
              aria-label="State"
              value={state}
              onChange={(e) => setState(e.target.value)}
            >
              {(data?.states.length
                ? data.states
                : [OSSG_CONFIG.homeState]
              ).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Button onClick={sync} disabled={busy} className="shrink-0">
              {busy ? "Loading…" : "Load areas"}
            </Button>
          </div>
        }
      />
      {status && (
        <Notice tone={status.ok ? "success" : "error"}>{status.text}</Notice>
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        {AREA_LEVELS.map((l) => (
          <Button
            key={l}
            size="sm"
            variant={l === level ? "default" : "outline"}
            onClick={() => {
              setLevel(l);
              setPage(0);
            }}
          >
            {LEVEL_LABEL[l]}
          </Button>
        ))}
        <input
          className={`${fieldClass} w-full max-w-xs`}
          placeholder="Search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
      </div>

      <Card>
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            {data ? "No areas here. Choose a state and load it." : "Loading…"}
          </p>
        ) : (
          <ul>
            {rows.slice(page * PAGE, (page + 1) * PAGE).map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 border-b px-3 py-2 last:border-0 border-border"
              >
                <span className="min-w-0 flex-1 text-sm">{a.path}</span>
                <input
                  key={a.abbreviation ?? ""}
                  className={`${fieldClass} w-28 uppercase`}
                  aria-label={`Abbreviation for ${a.name}`}
                  maxLength={6}
                  defaultValue={a.abbreviation ?? ""}
                  onBlur={(e) => save(a, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          {page + 1} of {pages}
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
