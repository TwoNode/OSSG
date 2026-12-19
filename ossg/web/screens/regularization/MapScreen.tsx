"use client";

/** Every plan of one service on one map, coloured by where it is. */
import { NAME_NOT_READ } from "@/ossg/domain/planName";
import { useEffect, useMemo, useState } from "react";
import {
  FLOWS,
  mapStyle,
  SERVICE_PATHS,
  STAGE_LABELS,
  stageLabel,
  type CaseMap,
  type CaseService,
} from "@/ossg/domain/cases";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { PlanMap, type MapShape } from "@/ossg/web/components/map/PlanMap";
import { planShape } from "@/ossg/web/components/map/planShape";
import { Notice, PageHeading } from "@/ossg/web/components/ui";

const TITLES: Record<CaseService, string> = {
  REGULARIZATION: "Regularization",
  REVOCATION: "Revocation",
};

/** One entry a stage, then the red that any returned plan takes. */
const legendOf = (service: CaseService) => [
  ...FLOWS[service].map((stage) => ({
    stage,
    returned: false,
    text: STAGE_LABELS[stage],
  })),
  { stage: FLOWS[service][0], returned: true, text: "Returned" },
];

export function CasesMap({ service }: { service: CaseService }) {
  const [data, setData] = useState<CaseMap>();
  const [error, setError] = useState("");
  // "View on map" on a list row comes here with ?plan=<id>.
  const [focusId, setFocusId] = useState<string>();
  useEffect(() => {
    setFocusId(
      new URLSearchParams(window.location.search).get("plan") ?? undefined
    );
  }, []);

  useEffect(() => {
    ossgFetch<CaseMap>(`/cases/map?service=${service}`)
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, [service]);

  const shapes: MapShape[] = useMemo(
    () =>
      (data?.plans ?? []).map((plan) => ({
        ...planShape({ ...plan, onMap: plan }),
        popup: {
          title: plan.planNumber ?? "No plan number",
          detail: `${plan.nameOnPlan || NAME_NOT_READ} · ${stageLabel(plan.stage, plan.returned)}`,
          href: `${SERVICE_PATHS[service]}/${plan.id}`,
          action: "Open the plan",
        },
      })),
    [data, service]
  );

  return (
    <div>
      <PageHeading
        title="Map viewer"
        description={`Every ${TITLES[service]} plan. Search for a plan or a place, zoom in for plan and pillar numbers, and press a parcel to open it.`}
      />
      {error && <Notice>{error}</Notice>}
      {data && data.total > data.plans.length && (
        <Notice tone="warning">
          Showing the newest {data.plans.length} of {data.total} plans.
        </Notice>
      )}
      {data?.total === 0 && <Notice tone="warning">No plans yet.</Notice>}
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {legendOf(service).map(({ stage, returned, text }) => {
          const { color, outline } = mapStyle(stage, returned);
          return (
            <li key={text} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-sm border-2"
                style={{
                  borderColor: color,
                  backgroundColor: outline ? "transparent" : color,
                }}
              />
              {text}
            </li>
          );
        })}
      </ul>
      <PlanMap
        shapes={shapes}
        label="Map of all plans"
        className="h-[calc(100dvh-17rem)] min-h-[22rem]"
        viewer
        focusId={focusId}
      />
    </div>
  );
}

export default function MapScreen() {
  return <CasesMap service="REGULARIZATION" />;
}
