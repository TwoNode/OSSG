import type { CaseStage } from "@/ossg/domain/cases";

/** "Sent to …", by the stage a plan goes to. */
export const SENT_TO: Partial<Record<CaseStage, string>> = {
  ZSO: "the Zonal Survey Officer",
  EXAMINATION: "examination",
  REVOCATION_2: "Revocation Officer 2",
  DIRECTOR_CADASTRAL: "the Director Cadastral",
  SURVEYOR_GENERAL: "the Surveyor General",
};

/** What the officer is told once a plan has been sent on. */
export function sentText(stage: CaseStage, nobodyAssigned: boolean) {
  const next = SENT_TO[stage] ?? "the next stage";
  return nobodyAssigned
    ? `Sent to ${next}. Nobody is assigned there yet; the Super Admin has been told.`
    : `Sent to ${next}.`;
}
