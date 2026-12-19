"use client";

/**
 * Every application with the officers or approved, coloured by where it stands,
 * and the Clearances approved by the direct route for those who may read them.
 */
import { useEffect, useState } from "react";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { DIRECT_CLEARANCE_COLOUR } from "@/ossg/domain/surfboardClearance";
import { PlanMap, type MapShape } from "@/ossg/web/components/map/PlanMap";
import { Notice, PageHeading } from "@/ossg/web/components/ui";

const KEY = [
  ["#4B5563", "Submitted"],
  ["#2563EB", "Charting approved"],
  ["#15803D", "Approved"],
  ["#DC2626", "Queried"],
  ["#111827", "Layout Plan (outline)"],
];
/** Shown only to those the map draws direct Clearances for, as it is not on every map. */
const DIRECT_KEY = [DIRECT_CLEARANCE_COLOUR, "Direct Clearance"];

export default function ReviewMapScreen() {
  const [shapes, setShapes] = useState<MapShape[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    ossgFetch<MapShape[]>("/surfboard-clearance/map")
      .then((list) => current && setShapes(list))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, []);

  return (
    <div>
      <PageHeading
        title="Clearance map"
        description="Search for a plan or a place, and press a parcel to see where its application stands."
      />
      {error && <Notice>{error}</Notice>}
      <ul className="mb-3 flex flex-wrap gap-4 text-sm">
        {[
          ...KEY,
          ...(shapes?.some((s) => s.color === DIRECT_KEY[0])
            ? [DIRECT_KEY]
            : []),
        ].map(([color, label]) => (
          <li key={label} className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm"
              style={{ background: color }}
              aria-hidden
            />
            {label}
          </li>
        ))}
      </ul>
      {shapes && shapes.length === 0 && (
        <p className="mb-3 text-sm text-muted-foreground">
          No applications or Clearances to show yet.
        </p>
      )}
      <PlanMap
        shapes={shapes ?? []}
        label="Clearance applications"
        className="h-[70vh]"
        viewer
      />
    </div>
  );
}
