"use client";

/** One application as the surveyor and the officers both see it. */
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/ossg/host/web/ui";
import type {
  ApplicationDetail,
  ApplicationPlanView,
} from "@/ossg/domain/applicationViews";
import { PROPERTY_TYPE_LABELS, type PlanValue } from "@/ossg/domain/clearance";
import { PlanMap } from "@/ossg/web/components/map/PlanMap";
import { PlanSketch } from "@/ossg/web/components/regularization/PlanSketch";
import {
  naira,
  StageBadge,
} from "@/ossg/web/components/application/StageBadge";
import { Panel } from "@/ossg/web/components/ui";

const valuesText = (values: PlanValue[]) =>
  values.map((v) => `${v.label} ${v.value}`).join(" · ");

const sqm = (area: number) =>
  `${area.toLocaleString(undefined, { maximumFractionDigits: 3 })} sqm`;

const COLOURS = {
  grey: "#4B5563",
  blue: "#2563EB",
  green: "#15803D",
  red: "#DC2626",
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString() : "";

export function ApplicationBody({
  detail,
  onFile,
  planExtra,
  children,
}: {
  detail: ApplicationDetail;
  /** Officers open the files the application kept; the surveyor has them in Surfboard. */
  onFile?: (planId: string, kind: "PDF" | "CAD", index: number) => void;
  /** What officers can do to one plan, placed at the end of its panel. */
  planExtra?: (plan: ApplicationPlanView) => ReactNode;
  /** The actions, placed under the summary. */
  children?: ReactNode;
}) {
  const [showMap, setShowMap] = useState(false);
  const stageColour = detail.status === "APPROVED" ? "green" : "grey";
  const shapes = useMemo(
    () => [
      ...(detail.layout?.ring
        ? [
            {
              id: "layout",
              ring: detail.layout.ring as [number, number][],
              color: "#111827",
              outline: true,
              label: detail.layout.planNumber,
            },
          ]
        : []),
      ...detail.plans.map((plan) => ({
        id: plan.id,
        ring: plan.ring as [number, number][],
        color:
          detail.status === "QUERIED"
            ? COLOURS.red
            : detail.approvals.some((a) => a.role === "CLEARANCE_CHARTING") &&
                detail.status !== "APPROVED"
              ? COLOURS.blue
              : COLOURS[stageColour],
        label: plan.planNumber ?? plan.originalPlanNumber,
      })),
    ],
    [detail, stageColour]
  );

  return (
    <div className="space-y-4">
      <Panel
        title={detail.number ?? "Clearance application"}
        description={[
          detail.surveyorName,
          detail.surconNumber,
          detail.submittedAt && `Submitted ${when(detail.submittedAt)}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <div className="flex flex-wrap items-center gap-3">
          <StageBadge detail={detail} />
          <span className="text-sm">
            Fee {naira(detail.fees.total)} (Clearance{" "}
            {naira(detail.fees.clearance)}, Charting{" "}
            {naira(detail.fees.charting)}), paid {naira(detail.paid)}
          </span>
        </div>
        {detail.layout && (
          <p className="mt-3 text-sm">
            Layout Plan:{" "}
            <span className="font-mono font-semibold">
              {detail.layout.planNumber}
            </span>{" "}
            · {detail.layout.surveyTitle}
          </p>
        )}
        {detail.status === "CLOSED" && (
          <p className="mt-3 text-sm">
            Closed: {detail.closedReason?.replace(/\.+$/, "")}. The fee is not
            refunded.
          </p>
        )}
        {detail.status === "APPROVED" && detail.chartingSkipped && (
          <p className="mt-3 text-sm text-muted-foreground">
            Approved by a Clearance Officer without the Charting Officer.
            Charting is still to be done.
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => setShowMap(!showMap)}
        >
          {showMap ? "Hide map" : "Show all on the map"}
        </Button>
        {showMap && (
          <div className="mt-3">
            <PlanMap shapes={shapes} label="Plans of this application" />
          </div>
        )}
      </Panel>

      {children}

      {detail.queries.length > 0 && (
        <Panel title="Queries">
          <ul className="space-y-3">
            {detail.queries.map((q) => (
              <li key={q.id} className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">
                  {q.raisedBy} · {q.officerName} · {when(q.createdAt)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                  {q.text}
                </p>
                {q.answerText ? (
                  <div className="mt-2 border-l-2 border-border pl-3">
                    <p className="text-xs text-muted-foreground">
                      Answer · {when(q.answeredAt)}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {q.answerText}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm font-medium">Not answered yet.</p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {detail.approvals.length > 0 && (
        <Panel title="Approvals">
          <ul className="space-y-1 text-sm">
            {detail.approvals.map((a) => (
              <li key={`${a.role}-${a.at}`}>
                {a.role === "CLEARANCE_CHARTING"
                  ? "Charting Officer"
                  : "Clearance Officer"}
                : {a.officerName} · {when(a.at)}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {detail.plans.map((plan) => (
        <Panel
          key={plan.id}
          title={`Plan ${plan.position} · ${PROPERTY_TYPE_LABELS[plan.propertyType]}`}
          description={[
            plan.originalPlanNumber,
            plan.surveyTitle,
            valuesText(plan.values),
            plan.areaName,
            sqm(plan.areaSqm),
            `Deeded ${plan.deededArea}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          {plan.nameOnPlan && (
            <p className="mb-3 text-sm">
              Name on the plan:{" "}
              <span className="font-medium">{plan.nameOnPlan}</span>
            </p>
          )}
          {plan.planNumber && (
            <p className="mb-3 text-sm">
              Official number{" "}
              <span className="break-all font-mono text-base font-semibold">
                {plan.planNumber}
              </span>
              {plan.originalPlanNumber !== plan.planNumber && (
                <span className="text-muted-foreground">
                  {" "}
                  (was {plan.originalPlanNumber})
                </span>
              )}
            </p>
          )}
          <PlanSketch
            corners={plan.corners}
            labels={plan.pillarLabels.length ? plan.pillarLabels : undefined}
          />
          <p className="mt-2 text-sm text-muted-foreground">
            Fee {naira(plan.fee.clearance + plan.fee.charting)} for{" "}
            {sqm(plan.fee.area)}
          </p>
          {onFile && plan.files.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {plan.files.map((file) => (
                <Button
                  key={`${file.kind}-${file.index}`}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onFile(plan.id, file.kind, file.index)}
                >
                  {file.kind} {file.index + 1}
                </Button>
              ))}
            </div>
          )}
          {planExtra?.(plan)}
        </Panel>
      ))}
    </div>
  );
}
