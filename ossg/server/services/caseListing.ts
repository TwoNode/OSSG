/**
 * What each row of a plans list carries beyond the plan itself: the newest files,
 * the last check, whether a signed copy may be downloaded, and what the officer
 * may do from the list. Read for the whole page in a few queries, not one a row.
 */
import { prisma } from "@/ossg/host/db";
import {
  DOWNLOAD_ROLES,
  FLOWS,
  nextStage,
  type CaseListRow,
  type CaseRow,
  type CaseService,
  type CaseStage,
} from "@/ossg/domain/cases";
import type { OssgActor } from "@/ossg/server/withOssg";

type Placed = CaseRow & {
  version: number;
  signed: { id: string } | null;
};

/** The first of each, rows being newest first. */
const firstBy = <T>(rows: T[], key: (row: T) => string) => {
  const found = new Map<string, T>();
  for (const row of rows) if (!found.has(key(row))) found.set(key(row), row);
  return found;
};

export async function listRowsFor(
  actor: OssgActor,
  service: CaseService,
  queue: "waiting" | "all",
  plans: Placed[]
): Promise<CaseListRow[]> {
  if (!plans.length) return [];
  const ids = plans.map((p) => p.id);
  const [documents, checks] = await Promise.all([
    prisma.ossgDocument.findMany({
      where: { caseId: { in: ids }, kind: { in: ["PDF", "CAD"] } },
      orderBy: { version: "desc" },
      select: { id: true, caseId: true, kind: true },
    }),
    prisma.ossgVerification.findMany({
      where: { caseId: { in: ids } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        caseId: true,
        documentId: true,
        caseVersion: true,
        status: true,
        score: true,
        problems: true,
      },
    }),
  ]);
  const newestFile = firstBy(documents, (d) => `${d.caseId}:${d.kind}`);
  const lastCheck = firstBy(checks, (c) => c.caseId);
  const mayDownload = DOWNLOAD_ROLES[service].some((r) =>
    actor.roles.includes(r)
  );
  const first = FLOWS[service][0];

  return plans.map(({ signed, ...plan }) => {
    const pdfId = newestFile.get(`${plan.id}:PDF`)?.id ?? null;
    const check = lastCheck.get(plan.id);
    // Everything on a "Waiting for me" row is the officer's own to act on; the
    // Surveyor General signs on the plan's own screen, where the signature is seen.
    const mine = queue === "waiting";
    const stage: CaseStage = plan.stage;
    return {
      ...plan,
      pdfId,
      cadId: newestFile.get(`${plan.id}:CAD`)?.id ?? null,
      signedCopy: !!signed && mayDownload,
      verification: check
        ? {
            status: check.status as "PASSED" | "FAILED" | "NEEDS_REVIEW",
            score: check.score,
            problems: check.problems,
            current:
              check.documentId === pdfId && check.caseVersion === plan.version,
          }
        : null,
      can: {
        submit: mine && stage === first,
        approve: mine && stage !== first && stage !== "SURVEYOR_GENERAL",
      },
      next: nextStage(service, stage),
    };
  });
}
