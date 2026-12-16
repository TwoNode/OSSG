import {
  applicationStage,
  type ApplicationDetail,
} from "@/ossg/domain/applicationViews";

const TONES = {
  grey: "bg-muted text-muted-foreground",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  green:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
};

export const naira = (amount: number) =>
  `₦${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export function StageBadge({
  detail,
}: {
  detail: Pick<ApplicationDetail, "status" | "approvals" | "chartingSkipped">;
}) {
  const stage = applicationStage(detail);
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONES[stage.colour]}`}
    >
      {stage.label}
    </span>
  );
}
