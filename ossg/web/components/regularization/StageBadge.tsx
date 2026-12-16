import { stageLabel, type CaseStage } from "@/ossg/domain/cases";

export function StageBadge({
  stage,
  returned,
}: {
  stage: CaseStage;
  returned: boolean;
}) {
  const tone = returned
    ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
    : stage === "SIGNED"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
      : "bg-muted text-muted-foreground";
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}
    >
      {stageLabel(stage, returned)}
    </span>
  );
}
