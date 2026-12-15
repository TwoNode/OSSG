import {
  mapStyle,
  stageLabel,
  type CaseStage,
  type ParcelOnMap,
} from "@/ossg/domain/cases";
import type { MapShape } from "./PlanMap";

/** A plan as the map draws it: coloured and labelled by its stage. */
export function planShape(plan: {
  id: string;
  planNumber: string | null;
  stage: CaseStage;
  returned: boolean;
  onMap: ParcelOnMap;
}): MapShape {
  const number = plan.planNumber ?? "No plan number";
  return {
    id: plan.id,
    ...plan.onMap,
    ...mapStyle(plan.stage, plan.returned),
    label: `${number}\n${stageLabel(plan.stage, plan.returned)}`,
  };
}
