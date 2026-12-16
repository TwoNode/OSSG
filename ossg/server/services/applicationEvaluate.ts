/**
 * Checking a Clearance application against the surveyor's real plans: which may
 * be submitted, what their coordinates and shapes say, where they lie, and what
 * they cost. Reads only; used to preview, to create the draft and to refresh it
 * when a query is answered.
 */
import { utmToLonLat } from "@/ossg/host/geo";
import { readPlans, type SurfboardPlanRow } from "@/ossg/host/surfboardPlans";
import type { LonLat, CornerPreview } from "@/ossg/domain/cases";
import type { PlanValue } from "@/ossg/domain/clearance";
import { ringArea } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import { planNumberText } from "@/ossg/domain/numbering";
import {
  pillarCoordinates,
  polygonVertices,
  shapeProblem,
} from "@/ossg/domain/shapeCheck";
import {
  applicationFees,
  layoutProblems,
  MAX_APPLICATION_PLANS,
  planProblems,
  type ApplicationFees,
} from "@/ossg/domain/surfboardClearance";
import type {
  ApplicationInput,
  ApplicationPlanInput,
} from "@/ossg/domain/applicationViews";
import { invalid } from "@/ossg/server/services/caseRules";
import { asked } from "@/ossg/server/services/clearanceService";
import { imageryPlacer } from "@/ossg/server/services/mapService";
import { clearanceOfPlans } from "@/ossg/server/services/planLocks";
import {
  locate,
  matchPreview,
  pathOf,
  readCorners,
} from "@/ossg/server/services/parcels";
import { getSetting } from "@/ossg/server/services/settingsService";

export type EvaluatedPlan = {
  row: SurfboardPlanRow;
  input: ApplicationPlanInput;
  corners: Point[];
  /** Whether the corners are the plan's own pillars, in their order. */
  fromPillars: boolean;
  areaSqm: number;
  areaId: string;
  areaName: string;
  values: PlanValue[];
  matched: (Point & { match: CornerPreview })[];
  warnings: string[];
  onImagery: LonLat[];
};

export type Evaluated = {
  stateId: string;
  layout: { row: SurfboardPlanRow; ring: LonLat[] };
  plans: EvaluatedPlan[];
  fees: ApplicationFees;
  feeVersion: number;
};

const label = (row: SurfboardPlanRow) => row.planNumber;

export async function evaluateApplication(
  userId: string,
  input: ApplicationInput,
  /** The application being refreshed, whose own plans are not "taken". */
  except?: string
): Promise<Evaluated> {
  const ids = input.plans.map((p) => p.planId);
  if (ids.length === 0) throw invalid("plans", "Choose at least one plan.");
  if (ids.length > MAX_APPLICATION_PLANS) {
    throw invalid(
      "plans",
      `One application takes at most ${MAX_APPLICATION_PLANS} plans.`
    );
  }
  if (new Set(ids).size !== ids.length) {
    throw invalid("plans", "A plan was chosen twice.");
  }

  const [rows, taken, fees, onImageryOf] = await Promise.all([
    readPlans([...ids, input.layoutPlanId]),
    clearanceOfPlans(ids, except),
    getSetting("clearance.fees"),
    imageryPlacer(),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));

  const layout = byId.get(input.layoutPlanId);
  if (!layout) throw invalid("layoutPlanId", "Choose the Layout Plan.");
  const layoutIssues = layoutProblems(
    {
      planType: layout.planType,
      deleted: layout.deleted,
      ownerId: layout.ownerId,
      sharedWith: layout.sharedWith,
    },
    userId,
    ids,
    layout.id
  );
  if (layoutIssues.length) {
    throw invalid("layoutPlanId", `${label(layout)}: ${layoutIssues[0]}`);
  }
  const layoutRing = polygonVertices(layout.geometry);

  const { asks, format } = await asked(input.propertyType);
  const evaluated: EvaluatedPlan[] = [];
  let stateId: string | null = null;

  for (const planInput of input.plans) {
    const row = byId.get(planInput.planId);
    if (!row) throw invalid("plans", "A chosen plan was not found.");
    const issues = planProblems(
      {
        ownerId: row.ownerId,
        deleted: row.deleted,
        status: row.status,
        redCopyStatus: row.redCopyStatus,
        planType: row.planType,
        inOpenTransfer: row.inOpenTransfer,
        clearance: taken.get(row.id) ?? "NONE",
      },
      userId
    );
    if (issues.length) throw invalid("plans", `${label(row)}: ${issues[0]}`);

    const stored = polygonVertices(row.geometry);
    if (!stored) {
      throw invalid(
        "plans",
        `${label(row)} has no single parcel shape (several parcels are not supported yet).`
      );
    }

    const typed = planInput.coordinates?.trim() ?? "";
    const own = pillarCoordinates(row.pillars);
    const text = typed || own;
    if (!text) {
      throw invalid(
        "coordinates",
        `${label(row)} has no easting and northing saved. Enter its coordinates.`
      );
    }
    const corners = readCorners(text);
    const lonLat = corners.map((c) =>
      utmToLonLat(c.easting, c.northing, planInput.crs)
    );
    const mismatch = shapeProblem(lonLat, stored);
    if (mismatch) throw invalid("coordinates", `${label(row)}: ${mismatch}`);

    const area = await locate(planInput.crs, corners);
    if (stateId && stateId !== area.stateId) {
      throw invalid("plans", "Every plan must be in the same state.");
    }
    stateId = area.stateId;

    const values = asks.map((name) => ({
      label: name,
      value: (planInput.values?.[name] ?? "").trim(),
    }));
    if (format.enabled) {
      const checked = planNumberText(format.segments, {
        state: "X",
        area: "X",
        counter: 1,
        values: Object.fromEntries(values.map((v) => [v.label, v.value])),
      });
      if (!checked.ok) {
        throw invalid("values", `${label(row)}: ${checked.problems[0]}`);
      }
    }

    const [areaName, matched] = await Promise.all([
      pathOf(area.stateId, area.id),
      matchPreview(
        area.stateId,
        { crs: planInput.crs, coordinates: text, picks: planInput.picks },
        corners
      ),
    ]);
    const warnings: string[] = [];
    if (matched.every((c) => c.match.kind === "registered")) {
      warnings.push(
        "Every corner already has a pillar number. Check this parcel has not been cleared before."
      );
    }
    if (matched.some((c) => c.match.kind === "ambiguous")) {
      warnings.push(
        "A corner matches more than one pillar. An officer will choose."
      );
    }
    evaluated.push({
      row,
      input: planInput,
      corners,
      fromPillars: !typed && !!own,
      areaSqm: ringArea(corners),
      areaId: area.id,
      areaName,
      values,
      matched,
      warnings,
      onImagery: onImageryOf(planInput.crs, corners),
    });
  }

  const totals = applicationFees(
    fees.value,
    evaluated.map((p) => p.areaSqm)
  );
  return {
    stateId: stateId!,
    layout: {
      row: layout,
      ring: layoutRing ? [...layoutRing, layoutRing[0]] : [],
    },
    plans: evaluated,
    fees: totals,
    feeVersion: fees.version,
  };
}
