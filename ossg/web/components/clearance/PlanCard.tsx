"use client";

/** One plan of a direct Clearance: its shape, numbers and drawing files. */
import { useMemo, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  PROPERTY_TYPE_LABELS,
  type ClearancePlanView,
  type ClearanceStatus,
  type PlanValue,
  type PropertyType,
} from "@/ossg/domain/clearance";
import { DOCUMENT_KINDS, DOCUMENT_RULES } from "@/ossg/domain/documents";
import { ConfirmButton } from "@/ossg/web/components/ConfirmButton";
import { FileSlot } from "@/ossg/web/components/FileSlot";
import { PlanMap } from "@/ossg/web/components/map/PlanMap";
import {
  AmendPlanPanel,
  type AmendablePlan,
} from "@/ossg/web/components/clearance/AmendPlanPanel";
import { PlanNameBox } from "@/ossg/web/components/clearance/PlanNameBox";
import { PlanSketch } from "@/ossg/web/components/regularization/PlanSketch";
import { Panel } from "@/ossg/web/components/ui";

/** "Block Number 3 · Plot Number 7". */
export const valuesText = (values: PlanValue[]) =>
  values.map((v) => `${v.label} ${v.value}`).join(" · ");

export const sqm = (area: number) =>
  `${area.toLocaleString(undefined, { maximumFractionDigits: 3 })} sqm`;

export function PlanCard({
  plan,
  status,
  canEdit,
  busy,
  onUpload,
  onDownload,
  onRemove,
  onName,
  amend,
}: {
  plan: ClearancePlanView;
  status: ClearanceStatus;
  canEdit: boolean;
  /** What is uploading now, as "<planId>:<kind>". */
  busy: string;
  onUpload: (kind: "PDF" | "CAD", file: File) => void;
  onDownload: (fileId: string) => void;
  onRemove: () => void;
  /** Saves a typed name (a draft, before it is approved). */
  onName?: (name: string) => void;
  /** Changing the approved plan: what its plan number asks for, and where to save. */
  amend?: {
    asks: Record<PropertyType, string[]>;
    version: number;
    base: string;
    resultHref: string;
    onSaved: () => Promise<void>;
  };
}) {
  const [showMap, setShowMap] = useState(false);
  const shapes = useMemo(
    () => [
      {
        id: plan.id,
        ...plan.onMap,
        color: status === "APPROVED" ? "#15803D" : "#4B5563",
        label: plan.planNumber ?? `Plan ${plan.position}`,
      },
    ],
    [plan, status]
  );

  return (
    <Panel
      title={`Plan ${plan.position} · ${PROPERTY_TYPE_LABELS[plan.propertyType]}`}
      description={[valuesText(plan.values), plan.areaName, sqm(plan.areaSqm)]
        .filter(Boolean)
        .join(" · ")}
    >
      {plan.planNumber && (
        <p className="mb-3 break-all font-mono text-base font-semibold">
          {plan.planNumber}
        </p>
      )}
      {plan.nameOnPlan && !canEdit && (
        <p className="mb-3 text-sm">
          Name on the plan:{" "}
          <span className="font-medium">{plan.nameOnPlan}</span>
        </p>
      )}
      {plan.linked && (
        <p className="mb-3 text-sm text-muted-foreground">
          The surveyor has linked this plan.
        </p>
      )}
      <PlanSketch
        corners={plan.corners}
        labels={plan.pillarLabels.length ? plan.pillarLabels : undefined}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={() => setShowMap(!showMap)}
      >
        {showMap ? "Hide map" : "Show map"}
      </Button>
      {showMap && (
        <div className="mt-3">
          <PlanMap shapes={shapes} label={`Map of plan ${plan.position}`} />
        </div>
      )}
      <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border pt-3 sm:grid-cols-2">
        {DOCUMENT_KINDS.map((kind) => (
          <FileSlot
            key={kind}
            title={DOCUMENT_RULES[kind].label}
            uploadLabel={`Upload ${DOCUMENT_RULES[kind].label} of plan ${plan.position}`}
            rule={DOCUMENT_RULES[kind]}
            files={plan.files.filter((f) => f.kind === kind)}
            onPick={canEdit ? (file) => onUpload(kind, file) : undefined}
            onDownload={onDownload}
            disabled={!!busy}
            busy={busy === `${plan.id}:${kind}`}
          />
        ))}
      </div>
      {canEdit && onName && (
        <PlanNameBox
          key={plan.nameOnPlan}
          position={plan.position}
          current={plan.nameOnPlan}
          disabled={!!busy}
          onSave={onName}
        />
      )}
      {amend && (
        <AmendPlanPanel key={plan.id} plan={plan as AmendablePlan} {...amend} />
      )}
      {canEdit && (
        <div className="mt-4">
          <ConfirmButton
            label="Remove plan"
            question={`Remove plan ${plan.position} and its files?`}
            confirmLabel="Yes, remove"
            disabled={!!busy}
            onConfirm={onRemove}
          />
        </div>
      )}
    </Panel>
  );
}
