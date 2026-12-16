"use client";

import { Button } from "@/ossg/host/web/ui";
import { useEffect, useMemo, useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice } from "@/ossg/web/components/ui";
import type { OfficerView } from "@/ossg/domain/officers";
import { areaPath, type AreaRow } from "@/ossg/domain/areas";
import { OSSG_ROLE_LABELS, type OssgRoleName } from "@/ossg/domain/roles";

/** The areas one officer covers in one role. */
export function AreaAssignment({
  officer,
  role,
  onSaved,
}: {
  officer: OfficerView;
  role: OssgRoleName;
  onSaved: () => void;
}) {
  // Undefined until the list has arrived, so "load the areas first" is not shown meanwhile.
  const [areas, setAreas] = useState<AreaRow[]>();
  const [chosen, setChosen] = useState<Set<string>>(
    () =>
      new Set(
        officer.areas.filter((a) => a.role === role).map((a) => a.area.id)
      )
  );
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    ossgFetch<{ areas: AreaRow[] }>("/areas")
      .then((d) => setAreas(d.areas))
      .catch((e) => setStatus({ ok: false, text: errorText(e) }));
  }, []);

  const labelled = useMemo(() => {
    const byId = new Map((areas ?? []).map((a) => [a.id, a]));
    return (areas ?? []).map((a) => ({ ...a, path: areaPath(a, byId) }));
  }, [areas]);

  const matches = labelled.filter((a) =>
    search
      ? a.path.toLowerCase().includes(search.toLowerCase())
      : chosen.has(a.id) || a.level === "STATE" || a.level === "LGA"
  );

  const save = async () => {
    setStatus(undefined);
    try {
      await ossgFetch(`/officers/${officer.id}/areas`, {
        method: "PUT",
        body: { role, areaIds: [...chosen] },
      });
      setStatus({ ok: true, text: "Areas saved." });
      onSaved();
    } catch (e) {
      setStatus({ ok: false, text: errorText(e) });
    }
  };

  return (
    <div className="rounded-lg border p-3 border-border">
      <h3 className="text-sm font-semibold">
        {OSSG_ROLE_LABELS[role]}: areas ({chosen.size})
      </h3>
      {status && (
        <div className="mt-2">
          <Notice tone={status.ok ? "success" : "error"}>{status.text}</Notice>
        </div>
      )}
      {!areas ? (
        !status && (
          <p className="mt-2 text-sm text-muted-foreground">Loading areas…</p>
        )
      ) : areas.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Load the administrative areas on the Areas page first.
        </p>
      ) : (
        <>
          <input
            className={`${fieldClass} mt-2 w-full`}
            placeholder="Search LGA, LCDA or ward"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ul className="mt-2 max-h-48 overflow-y-auto">
            {matches.slice(0, 100).map((a) => (
              <li key={a.id}>
                <label className="flex items-center gap-2 py-1 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0F6B4F]"
                    checked={chosen.has(a.id)}
                    onChange={(e) => {
                      const next = new Set(chosen);
                      if (e.target.checked) next.add(a.id);
                      else next.delete(a.id);
                      setChosen(next);
                    }}
                  />
                  <span className="min-w-0 flex-1">{a.path}</span>
                  <span className="text-xs text-muted-foreground">
                    {a.level}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex justify-end">
            <Button size="sm" variant="outline" onClick={save}>
              Save areas
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
