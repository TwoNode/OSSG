/** Running the check on a plan\u2019s newest PDF and keeping the result. */
import { prisma } from "@/ossg/host/db";
import { readFile } from "@/ossg/host/storage";
import type { CaseService, VerificationView } from "@/ossg/domain/cases";
import type { VerificationDetails } from "@/ossg/domain/verificationDetails";
import type { Point } from "@/ossg/domain/matching";
import { checkDrawing } from "@/ossg/server/services/verificationService";

type Plan = {
  id: string;
  version: number;
  corners: unknown;
  pillarLabels: string[];
  planNumber: string | null;
  service: CaseService;
};

export const latestPdf = (caseId: string) =>
  prisma.ossgDocument.findFirst({
    where: { caseId, kind: "PDF" },
    orderBy: { version: "desc" },
    select: { id: true, key: true },
  });

export async function runVerification(
  plan: Plan,
  document: { id: string },
  bytes: Buffer
): Promise<VerificationView> {
  const result = await checkDrawing(bytes, {
    corners: plan.corners as Point[],
    pillarLabels: plan.pillarLabels,
    // A Revocation plan's number is read from its own PDF, so there is nothing to
    // check it against: only its pillar numbers are checked.
    planNumber: plan.service === "REGULARIZATION" ? plan.planNumber : null,
  });
  const { details, ...found } = result;
  const saved = await prisma.ossgVerification.create({
    data: {
      caseId: plan.id,
      documentId: document.id,
      caseVersion: plan.version,
      ...found,
      // Stored as JSON; a check that found nothing to draw has none.
      details: details ? JSON.parse(JSON.stringify(details)) : undefined,
    },
  });
  return {
    ...result,
    checkedAt: saved.createdAt.toISOString(),
    current: true,
  };
}

/** Checks the newest PDF, or null when there is none. */
export async function verifyNewest(plan: Plan) {
  const pdf = await latestPdf(plan.id);
  return pdf ? runVerification(plan, pdf, await readFile(pdf.key)) : null;
}

export async function lastVerification(plan: {
  id: string;
  version: number;
}): Promise<VerificationView | null> {
  const [found, pdf] = await Promise.all([
    prisma.ossgVerification.findFirst({
      where: { caseId: plan.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    latestPdf(plan.id),
  ]);
  if (!found) return null;
  return {
    status: found.status as VerificationView["status"],
    score: found.score,
    problems: found.problems,
    checkedAt: found.createdAt.toISOString(),
    current: found.documentId === pdf?.id && found.caseVersion === plan.version,
    details: (found.details as VerificationDetails | null) ?? null,
  };
}
