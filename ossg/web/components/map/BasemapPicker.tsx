"use client";

/** The basemaps to choose from, folded away until asked for. */
import { Layers } from "lucide-react";
import { useId, useState } from "react";
import { BASEMAPS, type BasemapId } from "@/ossg/domain/mapView";

export function BasemapPicker({
  value,
  onChange,
}: {
  value: BasemapId;
  onChange: (id: BasemapId) => void;
}) {
  const name = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute bottom-6 left-2 z-10 text-sm text-foreground">
      {open && (
        <fieldset className="mb-1 rounded-lg border border-border bg-background/95 p-1.5 shadow-md backdrop-blur">
          <legend className="sr-only">Basemap</legend>
          {BASEMAPS.map((basemap) => (
            <label
              key={basemap.id}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-muted"
            >
              <input
                type="radio"
                name={name}
                value={basemap.id}
                checked={value === basemap.id}
                onChange={() => onChange(basemap.id)}
              />
              {basemap.label}
            </label>
          ))}
        </fieldset>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="flex items-center gap-1.5 rounded-lg border border-border bg-background/95 px-2.5 py-1.5 font-medium shadow-md backdrop-blur hover:bg-muted"
      >
        <Layers className="h-4 w-4" aria-hidden="true" />
        Basemap
      </button>
    </div>
  );
}
