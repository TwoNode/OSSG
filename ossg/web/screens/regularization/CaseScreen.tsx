"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  SERVICE_PATHS,
  STAGE_LABELS,
  type CaseDetail,
  type CaseSaved,
  type CaseService,
} from "@/ossg/domain/cases";
import { NAME_NOT_READ } from "@/ossg/domain/planName";
import { flagText } from "@/ossg/domain/revocation";
import { PillarTableEditor } from "@/ossg/web/components/revocation/PillarTableEditor";
import { PlanNumberPanel } from "@/ossg/web/components/revocation/PlanNumberPanel";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import {
  ReturnPanel,
  SendPanel,
  SignedPanel,
  SignPanel,
} from "@/ossg/web/components/regularization/DecisionPanels";
import { DocumentsPanel } from "@/ossg/web/components/regularization/DocumentsPanel";
import { NameOnPlanPanel } from "@/ossg/web/components/regularization/NameOnPlanPanel";
import { CoordinatesEditor } from "@/ossg/web/components/regularization/CoordinatesEditor";
import { PlanMap } from "@/ossg/web/components/map/PlanMap";
import { planShape } from "@/ossg/web/components/map/planShape";
import { PlanSketch } from "@/ossg/web/components/regularization/PlanSketch";
import { StageBadge } from "@/ossg/web/components/regularization/StageBadge";
import { Notice, PageHeading, Panel } from "@/ossg/web/components/ui";

const EVENTS: Record<string, string> = {
  CREATED: "Created",
  COORDINATES_CHANGED: "Coordinates changed",
  FILE_UPLOADED: "File uploaded",
  SUBMITTED: "Sent to examination",
  APPROVED: "Approved at examination",
  RETURNED: "Returned",
  SIGNED: "Signed",
  PLAN_NUMBER_CHANGED: "Plan number entered",
  PLAN_NUMBER_READ: "Plan number read from the PDF",
  NAME_READ: "Name read from the PDF",
  NAME_CHANGED: "Name on the plan entered",
};

/** Revocation has more than one approval, so each says where the plan went. */
const eventName = (service: CaseService, action: string) =>
  service === "REVOCATION" && (action === "SUBMITTED" || action === "APPROVED")
    ? action === "SUBMITTED"
      ? "Sent on"
      : "Approved"
    : (EVENTS[action] ?? action);

/** The plan's own page. */
export default function CaseScreen() {
  const { caseId } = useParams<{ caseId: string }>();
  return <CaseView caseId={caseId} />;
}

/**
 * One plan with everything an officer does to it. On its own page it fills the
 * page; `embedded` draws it as a card on the "Waiting for me" tab, where the plan
 * showing is the one that page would show, and `onChanged` tells the list when
 * an action has moved the plan on.
 */
export function CaseView({
  caseId,
  embedded = false,
  onChanged,
}: {
  caseId: string;
  embedded?: boolean;
  onChanged?: () => void;
}) {
  const [plan, setPlan] = useState<CaseDetail>();
  const [error, setError] = useState("");
  const [changing, setChanging] = useState(false);
  const [done, setDone] = useState("");

  const [showMap, setShowMap] = useState(false);
  const shapes = useMemo(() => (plan ? [planShape(plan)] : []), [plan]);

  const load = useCallback(
    () =>
      ossgFetch<CaseDetail>(`/cases/${caseId}`)
        .then(setPlan)
        .catch((e) => setError(errorText(e))),
    [caseId]
  );
  useEffect(() => void load(), [load]);

  function finish(outcome: { done?: string; error?: string }) {
    // Loaded first, so a message never sits beside the old state.
    return load().then(() => {
      setDone(outcome.done ?? "");
      setError(outcome.error ?? "");
      onChanged?.();
    });
  }

  if (!plan) {
    return error ? (
      <Notice>{error}</Notice>
    ) : (
      <p className="text-sm text-muted-foreground">Loading…</p>
    );
  }

  // Events are newest first, so this is why it is back.
  const returned = plan.returned
    ? plan.events.find((e) => e.action === "RETURNED")
    : undefined;

  return (
    <div>
      {embedded ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-all font-mono text-lg font-bold">
              {plan.planNumber ?? "No plan number"}
            </h2>
            <p className="break-words text-sm text-muted-foreground">
              {plan.nameOnPlan || NAME_NOT_READ} · {plan.areaName}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StageBadge stage={plan.stage} returned={plan.returned} />
            <Link
              href={`${SERVICE_PATHS[plan.service]}/${plan.id}`}
              className="text-sm font-medium text-[#0F6B4F] underline"
            >
              Open on its own page
            </Link>
          </div>
        </div>
      ) : (
        <PageHeading
          title={plan.planNumber ?? "No plan number"}
          description={`${plan.nameOnPlan || NAME_NOT_READ} · ${plan.areaName}`}
          action={<StageBadge stage={plan.stage} returned={plan.returned} />}
        />
      )}
      {returned && (
        <Notice tone="warning">
          <strong>Returned by {returned.actorName}:</strong>{" "}
          <span className="whitespace-pre-line break-words">
            {returned.comment}
          </span>
        </Notice>
      )}
      {plan.flags.length > 0 && (
        <Notice tone="warning">
          <p className="font-semibold">
            Offline pillar numbers to look at (nothing is changed):
          </p>
          <ul className="mt-1 list-disc pl-5">
            {plan.flags.map((flag) => (
              <li key={flagText(flag)} className="break-words">
                {flagText(flag)}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {done && <Notice tone="success">{done}</Notice>}
      {error && <Notice>{error}</Notice>}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel
          title="Parcel"
          description={`${plan.areaSqm.toLocaleString(undefined, { maximumFractionDigits: 3 })} sqm · ${plan.crs}${plan.location ? ` · ${plan.location}` : ""}`}
        >
          <PlanSketch corners={plan.corners} labels={plan.pillarLabels} />
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            aria-expanded={showMap}
            onClick={() => setShowMap(!showMap)}
          >
            {showMap ? "Hide map" : "Show map"}
          </Button>
          {showMap && (
            <div className="mt-3">
              <PlanMap shapes={shapes} label="Map of the plan" />
            </div>
          )}
          <ul className="mt-3 divide-y divide-border rounded-md border border-border">
            {plan.corners.map((corner, i) => (
              <li
                key={i}
                className="flex flex-wrap justify-between gap-2 px-3 py-2 font-mono text-xs"
              >
                <span className="font-semibold">{plan.pillarLabels[i]}</span>
                <span>
                  E {corner.easting.toFixed(3)} · N {corner.northing.toFixed(3)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="space-y-4">
          {plan.signed && <SignedPanel plan={plan} />}
          {plan.can.changePlanNumber && (
            <PlanNumberPanel
              key={`number-${plan.version}-${plan.planNumber}`}
              plan={plan}
              onDone={finish}
            />
          )}
          {plan.can.changeName && (
            <NameOnPlanPanel
              key={`name-${plan.version}-${plan.nameOnPlan}`}
              plan={plan}
              onDone={finish}
            />
          )}
          <DocumentsPanel
            plan={plan}
            onChanged={() => {
              // What was said about the old files no longer holds.
              setError("");
              setDone("");
              return load();
            }}
          />
          {(plan.can.submit || plan.can.approve) && (
            <SendPanel plan={plan} onDone={finish} />
          )}
          {plan.can.sign && <SignPanel plan={plan} onDone={finish} />}
          {plan.can.returnTo.length > 0 && (
            // Starts again when the plan moves.
            <ReturnPanel key={plan.version} plan={plan} onDone={finish} />
          )}
          {plan.can.changeCoordinates && (
            <Panel
              title="Change coordinates"
              description={
                plan.service === "REVOCATION"
                  ? "The pillar numbers are the offline ones in the table."
                  : "Matching pillar numbers stay. The plan number stays."
              }
            >
              {changing && plan.service === "REVOCATION" ? (
                <PillarTableEditor
                  key={plan.version}
                  initialCrs={plan.crs}
                  initialRows={plan.corners.map((c, i) => ({
                    ...c,
                    label: plan.pillarLabels[i],
                  }))}
                  caseId={plan.id}
                  confirmLabel="Save the new shape"
                  onConfirm={async (input) => {
                    await ossgFetch(`/revocations/${caseId}/table`, {
                      method: "PUT",
                      body: {
                        ...input,
                        confirmed: true,
                        version: plan.version,
                      },
                    });
                    setDone("Saved.");
                    setChanging(false);
                    await load();
                  }}
                />
              ) : changing ? (
                <CoordinatesEditor
                  // Starts again after each save.
                  key={plan.version}
                  initialCrs={plan.crs}
                  confirmLabel="Save the new shape"
                  onConfirm={async ({ crs, coordinates, picks }) => {
                    const saved = await ossgFetch<CaseSaved>(
                      `/cases/${caseId}/coordinates`,
                      {
                        method: "PUT",
                        body: {
                          crs,
                          coordinates,
                          picks,
                          version: plan.version,
                        },
                      }
                    );
                    const list = (isNew: boolean) =>
                      saved.pillars
                        .filter((p) => p.isNew === isNew)
                        .map((p) => p.label)
                        .join(", ") || "none";
                    setDone(
                      `Saved. Kept: ${list(false)}. New: ${list(true)}. Freed for reuse: ${saved.freed.join(", ") || "none"}.`
                    );
                    setChanging(false);
                    await load();
                  }}
                />
              ) : (
                <Button variant="outline" onClick={() => setChanging(true)}>
                  Enter new coordinates
                </Button>
              )}
            </Panel>
          )}
          <Panel title="History">
            <ol className="space-y-3 text-sm">
              {plan.events.map((event) => (
                <li key={event.id}>
                  <p className="font-medium">
                    {eventName(plan.service, event.action)}
                    {(event.action === "RETURNED" ||
                      (plan.service === "REVOCATION" &&
                        ["SUBMITTED", "APPROVED"].includes(event.action))) &&
                      ` · now ${STAGE_LABELS[event.stage].toLowerCase()}`}
                  </p>
                  {event.comment && (
                    <p className="whitespace-pre-line break-words text-muted-foreground">
                      {event.comment}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {event.actorName} ·{" "}
                    {new Date(event.createdAt).toLocaleString()}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
